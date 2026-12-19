/**
 * Cliente da API da Cohere (v2), usado no servidor para os embeddings
 * (embed-v4.0) e o reranking (rerank). A chave nunca sai do servidor.
 */
import { config } from '../config';
import { noteRetry, traceCohere } from '../observability/tracing';
import { recordUsage } from '../rag/usage';
import { embedCost, rerankCost } from './pricing';

type BilledUnits = { meta?: { billed_units?: { input_tokens?: number; search_units?: number } } };

const BASE_URL = 'https://api.cohere.com/v2';
/** A API aceita até 96 textos por chamada de embed. */
const EMBED_BATCH = 96;

export const cohereConfigured = () => Boolean(config.cohereApiKey);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Tentativas quando a Cohere responde 429 (limite por minuto, comum na chave de teste). */
const MAX_RETRIES = 5;
/** Tempo máximo de uma tentativa. Uma conexão nova pode travar; desistir cedo e tentar de novo sai mais rápido. */
const ATTEMPT_TIMEOUT_MS = 12_000;
/** Tentativas quando a chamada falha na rede ou estoura o tempo (antes de qualquer resposta). */
const MAX_NETWORK_RETRIES = 2;

async function call<T>(endpoint: string, body: unknown): Promise<T> {
  if (!config.cohereApiKey) throw new Error('COHERE_API_KEY não configurada no servidor.');
  let networkFailures = 0;
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(`${BASE_URL}/${endpoint}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.cohereApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      });
    } catch (error) {
      // Timeout ou falha de rede: a requisição não foi processada, então repetir é seguro.
      if (networkFailures++ < MAX_NETWORK_RETRIES) {
        noteRetry('network');
        console.warn(`Cohere ${endpoint}: ${(error as Error).name}, tentando de novo.`);
        continue;
      }
      throw new Error(`Cohere ${endpoint} não respondeu depois de ${MAX_NETWORK_RETRIES + 1} tentativas.`);
    }
    if (response.status === 429 && attempt < MAX_RETRIES) {
      // Espera o que a API pedir (Retry-After) ou recua de forma exponencial.
      noteRetry('rate-limit');
      const retryAfter = Number(response.headers.get('retry-after'));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt);
      continue;
    }
    const data = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) {
      const error = new Error(`Cohere ${endpoint} respondeu ${response.status}: ${data.message ?? 'erro'}`);
      throw Object.assign(error, { status: response.status });
    }
    return data;
  }
}

/**
 * Gera embeddings. `search_document` para os chunks indexados e
 * `search_query` para a pergunta: a Cohere otimiza cada lado da busca.
 */
export async function embedTexts(texts: string[], inputType: 'search_document' | 'search_query'): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    const billedTokens = (r: BilledUnits) => r.meta?.billed_units?.input_tokens ?? 0;
    const data = await traceCohere(
      'embeddings',
      config.cohereEmbedModel,
      () =>
        call<{ embeddings: { float: number[][] } } & BilledUnits>('embed', {
          model: config.cohereEmbedModel,
          texts: texts.slice(i, i + EMBED_BATCH),
          input_type: inputType,
          embedding_types: ['float'],
          output_dimension: config.embeddingDimensions,
        }),
      (r) => ({ inputTokens: billedTokens(r), costUsd: embedCost(config.cohereEmbedModel, billedTokens(r)) })
    );
    vectors.push(...data.embeddings.float);
    const tokens = billedTokens(data);
    recordUsage({
      stage: inputType === 'search_document' ? 'embed-documents' : 'embed-query',
      provider: 'Cohere',
      model: config.cohereEmbedModel,
      inputTokens: tokens,
      costUsd: embedCost(config.cohereEmbedModel, tokens),
    });
  }
  return vectors;
}

/** Reordena os documentos pela relevância para a pergunta (cross-encoder). */
export async function rerank(query: string, documents: string[], topN: number) {
  const billedSearches = (r: BilledUnits) => r.meta?.billed_units?.search_units ?? 1;
  const data = await traceCohere(
    'rerank',
    config.cohereRerankModel,
    () =>
      call<{ results: { index: number; relevance_score: number }[] } & BilledUnits>('rerank', {
        model: config.cohereRerankModel,
        query,
        documents,
        top_n: topN,
      }),
    (r) => ({ costUsd: rerankCost(config.cohereRerankModel, billedSearches(r)) })
  );
  const searches = billedSearches(data);
  recordUsage({
    stage: 'rerank',
    provider: 'Cohere',
    model: config.cohereRerankModel,
    searchUnits: searches,
    costUsd: rerankCost(config.cohereRerankModel, searches),
  });
  return data.results.map((r) => ({ index: r.index, score: r.relevance_score }));
}
