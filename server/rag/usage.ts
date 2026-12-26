/**
 * Medição de custo. Cada chamada à Cohere ou ao Claude registra os tokens que
 * a API informou no medidor da operação em andamento (AsyncLocalStorage), sem
 * precisar passar o medidor de função em função. No fim, a operação vira uma
 * linha em rag.usage_operations, com o custo real e o custo estimado sem
 * roteamento (o Claude Opus fazendo tudo, com os documentos inteiros no prompt).
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { pool } from '../db/pool';
import { BASELINE_MODEL, claudeCost } from '../ai/pricing';

export type UsageStage = 'embed-documents' | 'embed-query' | 'analysis' | 'cache' | 'rerank' | 'answer' | 'verification';
export type UsageOperation = 'ingest' | 'search' | 'ask' | 'eval';

export interface UsageEvent {
  stage: UsageStage;
  provider: 'Cohere' | 'Anthropic';
  model: string;
  inputTokens: number;
  outputTokens: number;
  searchUnits: number;
  costUsd: number;
}

interface Meter {
  events: UsageEvent[];
  /** Texto dos trechos que foram para o prompt: sem roteamento, ele seria os documentos inteiros. */
  sourcesTokens: number;
}

const storage = new AsyncLocalStorage<Meter>();

/** Chamado pelos clientes da Cohere e do Claude depois de cada resposta. */
export function recordUsage(event: Omit<UsageEvent, 'inputTokens' | 'outputTokens' | 'searchUnits'> & Partial<UsageEvent>) {
  storage.getStore()?.events.push({ inputTokens: 0, outputTokens: 0, searchUnits: 0, ...event });
}

/** Registra uma resposta do Claude com os tokens que a API cobrou. */
export function recordClaudeUsage(
  stage: 'analysis' | 'cache' | 'answer' | 'verification',
  model: string,
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number | null;
    cache_read_input_tokens?: number | null;
  }
) {
  const tokens = {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
  };
  recordUsage({
    stage,
    provider: 'Anthropic',
    model,
    inputTokens: tokens.inputTokens + tokens.cacheWriteTokens + tokens.cacheReadTokens,
    outputTokens: tokens.outputTokens,
    costUsd: claudeCost(model, tokens),
  });
}

/** Custo, até aqui, do que um acerto no cache evita: rerank, resposta e verificação. */
export const generationCost = () =>
  (storage.getStore()?.events ?? [])
    .filter((e) => e.stage === 'rerank' || e.stage === 'answer' || e.stage === 'verification')
    .reduce((sum, e) => sum + e.costUsd, 0);

/** Custo da operação até aqui, somando todas as chamadas. */
export const operationCost = () => (storage.getStore()?.events ?? []).reduce((sum, e) => sum + e.costUsd, 0);

/** Informa quantos tokens de trechos foram para o prompt da resposta. */
export function recordSourcesText(text: string) {
  const meter = storage.getStore();
  if (meter) meter.sourcesTokens += estimateTokens(text);
}

/** Estimativa usada só na comparação sem roteamento: ~4 caracteres por token. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

/** Instruções que o Opus precisaria para achar e ordenar os trechos sozinho. */
const SEARCH_PROMPT_TOKENS = 400;
/** Saída estimada dessa busca: a lista dos trechos escolhidos. */
const SEARCH_OUTPUT_TOKENS = 150;

/**
 * Roda `fn` medindo as chamadas aos modelos e grava a operação. Falha ao gravar
 * o custo nunca derruba a operação.
 */
export async function metered<T>(
  options: { operation: UsageOperation; source: string; question?: string; documentId?: string | null; baseline?: boolean },
  fn: () => Promise<T>
): Promise<T> {
  const meter: Meter = { events: [], sourcesTokens: 0 };
  try {
    return await storage.run(meter, fn);
  } finally {
    if (meter.events.length > 0) await saveOperation(options, meter).catch((e) => console.error('Custo não gravado:', e.message));
  }
}

async function documentsTokens(documentId: string | null | undefined) {
  const { rows } = await pool!.query<{ chars: string }>(
    `SELECT coalesce(sum(length(parsed_markdown)), 0) AS chars FROM rag.documents
      WHERE ($1::uuid IS NULL AND active) OR id = $1::uuid`,
    [documentId ?? null]
  );
  return Math.ceil(Number(rows[0].chars) / 4);
}

async function saveOperation(
  options: { operation: UsageOperation; source: string; question?: string; documentId?: string | null; baseline?: boolean },
  meter: Meter
) {
  const cost = meter.events.reduce((sum, e) => sum + e.costUsd, 0);
  let baselineIn = 0;
  let baselineOut = 0;
  if (options.baseline !== false && options.operation !== 'ingest') {
    // Sem roteamento não há índice nem reranker: o Opus lê os documentos inteiros.
    const docs = await documentsTokens(options.documentId);
    const generation = meter.events.filter((e) => e.stage === 'answer' || e.stage === 'verification');
    if (generation.length > 0) {
      for (const e of generation) {
        baselineIn += Math.max(0, e.inputTokens - meter.sourcesTokens) + docs;
        baselineOut += e.outputTokens;
      }
    } else if (meter.events.some((e) => e.stage === 'rerank' || e.stage === 'embed-query')) {
      baselineIn = docs + SEARCH_PROMPT_TOKENS + estimateTokens(options.question ?? '');
      baselineOut = SEARCH_OUTPUT_TOKENS;
    }
  }
  const baselineUsd = claudeCost(BASELINE_MODEL, { inputTokens: baselineIn, outputTokens: baselineOut });
  await pool!.query(
    `INSERT INTO rag.usage_operations
       (operation, source, events, cost_usd, baseline_input_tokens, baseline_output_tokens, baseline_usd)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [options.operation, options.source, JSON.stringify(meter.events), cost, baselineIn, baselineOut, baselineUsd]
  );
}

// ---------------------------------------------------------------------------
// Resumo para a tela
// ---------------------------------------------------------------------------

/** Quando o dono limpou os custos pela última vez, ou null. */
export async function lastCostReset(): Promise<Date | null> {
  const { rows } = await pool!.query<{ at: Date | null }>('SELECT max(reset_at) AS at FROM rag.cost_resets');
  return rows[0].at;
}

/** Zera a soma da tela a partir de agora. Não apaga operação nenhuma. */
export async function resetCosts(): Promise<Date> {
  const { rows } = await pool!.query<{ reset_at: Date }>('INSERT INTO rag.cost_resets DEFAULT VALUES RETURNING reset_at');
  return rows[0].reset_at;
}

export async function usageSummary(since: Date | null) {
  const db = pool!;
  const byModel = await db.query(
    `SELECT e.provider, e.model, e.stage,
            count(*)::int AS calls,
            sum(e."inputTokens")::bigint AS input_tokens,
            sum(e."outputTokens")::bigint AS output_tokens,
            sum(e."searchUnits")::bigint AS search_units,
            sum(e."costUsd")::float8 AS cost_usd
       FROM rag.usage_operations u
      CROSS JOIN jsonb_to_recordset(u.events)
            AS e(stage text, provider text, model text, "inputTokens" int, "outputTokens" int, "searchUnits" int, "costUsd" float8)
      WHERE $1::timestamptz IS NULL OR u.created_at >= $1
      GROUP BY 1, 2, 3
      ORDER BY 1 DESC, 2, 3`,
    [since]
  );
  const byOperation = await db.query(
    `SELECT operation, count(*)::int AS operations,
            sum(cost_usd)::float8 AS cost_usd,
            sum(baseline_input_tokens)::bigint AS baseline_input_tokens,
            sum(baseline_output_tokens)::bigint AS baseline_output_tokens,
            sum(baseline_usd)::float8 AS baseline_usd
       FROM rag.usage_operations
      WHERE $1::timestamptz IS NULL OR created_at >= $1
      GROUP BY operation`,
    [since]
  );
  return {
    byModel: byModel.rows.map((r) => ({
      provider: r.provider,
      model: r.model,
      stage: r.stage as UsageStage,
      calls: r.calls,
      inputTokens: Number(r.input_tokens),
      outputTokens: Number(r.output_tokens),
      searchUnits: Number(r.search_units),
      costUsd: r.cost_usd,
    })),
    byOperation: byOperation.rows.map((r) => ({
      operation: r.operation as UsageOperation,
      operations: r.operations,
      costUsd: r.cost_usd,
      baselineInputTokens: Number(r.baseline_input_tokens),
      baselineOutputTokens: Number(r.baseline_output_tokens),
      baselineUsd: r.baseline_usd,
    })),
  };
}
