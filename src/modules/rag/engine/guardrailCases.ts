/** Os guardrails vistos numa pergunta só: o que cada um conferiu nela e o que faz quando há um erro. */
import type { FaithfulnessClaim, SearchResult, StoredAskRun } from '../api/ragApi';

export interface GuardedRun {
  createdAt: string;
  question: string;
  /** A pergunta como foi para a busca, já com o que veio da conversa. */
  search: string;
  /** Trechos que o perfil podia ler e os que ficaram fora da busca. */
  searchable: number | null;
  blockedByAccess: number | null;
  /** Notas do reranking dos trechos que foram para o prompt. */
  scores: number[];
  answer: string;
  claims: FaithfulnessClaim[];
}

/** Nota mínima do reranking, a mesma do servidor. */
const MIN_SCORE = 0.1;

export const checkedClaims = (run: StoredAskRun) => run.steps.filter((s) => s.claims?.length).at(-1)?.claims ?? null;

export function guardedRunFrom(run: StoredAskRun, search: SearchResult): GuardedRun | null {
  const answer = run.steps.filter((s) => s.answer).at(-1)?.answer;
  const claims = checkedClaims(run);
  if (!answer || !claims) return null;
  return {
    createdAt: run.createdAt,
    question: run.question,
    search: search.query,
    searchable: search.searchable,
    blockedByAccess: search.blockedByAccess,
    scores: search.reranked.slice(0, search.topN).flatMap((r) => (r.score >= MIN_SCORE ? [r.score] : [])),
    answer,
    claims,
  };
}

/** O que a resposta admitiu não saber: a lista embaixo do título que fala do que falta nos trechos. */
export function admittedGaps(answer: string): string[] {
  const lines = answer.split('\n').map((l) => l.trim());
  const title = lines.findIndex((l) => /^(\*\*|#).*\bnão\b/i.test(l));
  if (title < 0) return [];
  const after = lines.slice(title + 1).filter(Boolean);
  const end = after.findIndex((l) => !l.startsWith('- '));
  return (end < 0 ? after : after.slice(0, end)).map((l) => l.slice(2).replace(/\s*\[Fonte \d+\]/g, ''));
}

/** Quantas citações a resposta fez e quais fontes usou. */
export function citedSources(answer: string): { total: number; sources: number[] } {
  const cited = [...answer.matchAll(/\[Fonte\s+(\d+)\]/gi)].map((m) => Number(m[1]));
  return { total: cited.length, sources: [...new Set(cited)].sort((a, b) => a - b) };
}
