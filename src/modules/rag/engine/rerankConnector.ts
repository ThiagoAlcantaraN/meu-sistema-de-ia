import type { DocumentChunk } from '../../../shared/types/domain';
import { localRerankScore } from './hybridSearch';

export interface RerankResult {
  provider: 'cohere' | 'local';
  model: string;
  /** Por que caiu no reranker local, quando for o caso. */
  notice?: string;
  ranked: { chunk: DocumentChunk; score: number; rank: number; previousRank: number }[];
}

/** Se o servidor tem a chave da Cohere (consultado uma vez, em /api/health). */
let cohereAvailable: Promise<boolean> | null = null;
function isCohereConfigured() {
  cohereAvailable ??= fetch('/api/health')
    .then((res) => res.json())
    .then((health) => Boolean(health?.cohereConfigured))
    .catch(() => false);
  return cohereAvailable;
}

/**
 * Reordena os candidatos da busca híbrida. Tenta o Cohere Rerank pelo servidor
 * (POST /api/rerank); se a chave não estiver configurada ou a chamada falhar,
 * usa o reranker local, avisando o motivo.
 */
export async function rerankCandidates(query: string, candidates: DocumentChunk[], topN: number): Promise<RerankResult> {
  const previousRank = new Map(candidates.map((c, i) => [c.id, i + 1]));
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const finish = (provider: RerankResult['provider'], model: string, scored: { id: string; score: number }[], notice?: string) => ({
    provider,
    model,
    notice,
    ranked: scored
      .filter((s) => byId.has(s.id))
      .sort((a, b) => b.score - a.score)
      .slice(0, topN)
      .map((s, index) => ({ chunk: byId.get(s.id)!, score: s.score, rank: index + 1, previousRank: previousRank.get(s.id)! })),
  });

  let notice = 'COHERE_API_KEY não está configurada no servidor.';
  try {
    if (!(await isCohereConfigured())) throw new Error('sem-chave');
    const res = await fetch('/api/rerank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, topN, documents: candidates.map((c) => ({ id: c.id, text: c.content })) }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.results)) return finish('cohere', data.model, data.results);
    if (res.status !== 503) notice = data.error || `O servidor respondeu ${res.status}.`;
  } catch (error) {
    if (!(error instanceof Error && error.message === 'sem-chave')) notice = 'Não foi possível falar com o servidor.';
  }
  return finish(
    'local',
    'reranker local',
    candidates.map((c) => ({ id: c.id, score: localRerankScore(query, `${c.metadata.sectionHeading} ${c.content}`) })),
    notice
  );
}
