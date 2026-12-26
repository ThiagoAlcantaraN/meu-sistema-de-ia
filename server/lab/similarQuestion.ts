/**
 * Acha, entre perguntas já conhecidas, a que pede a mesma coisa. Passa por dois
 * filtros: similaridade dos vetores acima do mínimo e mesmo assunto.
 */
import { sameSubject } from './sameSubject';
import { similarity, vectorOf } from './vectors';

export function mostSimilar<T extends { question: string }>(text: string, known: Iterable<T>, minSimilarity: number) {
  const vector = vectorOf(text);
  if (!vector) return null;
  const close: { match: T; similarity: number }[] = [];
  for (const candidate of known) {
    const other = vectorOf(candidate.question);
    const score = other ? similarity(vector, other) : 0;
    if (score >= minSimilarity) close.push({ match: candidate, similarity: score });
  }
  return close.sort((a, b) => b.similarity - a.similarity).find((c) => sameSubject(text, c.match.question)) ?? null;
}
