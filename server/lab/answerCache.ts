/**
 * O cache de respostas do laboratório. Dois níveis: a mesma pergunta (sem contar
 * maiúsculas, acentos e pontuação) e a parecida (similarQuestion.ts).
 *
 * Fica na memória e sobrevive de uma simulação para a outra, até vencer, o
 * documento mudar ou alguém limpar. Com vários servidores, seria um Redis.
 */
import type { LabCacheState } from '../../src/shared/types/lab';
import { DOCUMENTS } from './dataset';
import { normalizeQuestion } from './normalize';
import { mostSimilar } from './similarQuestion';

export interface Answer {
  question: string;
  answer: string;
  /** O documento de onde a resposta saiu. */
  documentId: string;
}
interface Entry extends Answer {
  expiresAt: number;
}
export interface CacheHit {
  level: 'exato' | 'semantico';
  answer: Answer;
  similarity: number;
}

export class AnswerCache {
  private entries = new Map<string, Entry>();
  private versions = new Map<string, number>();

  constructor(private readonly now: () => number = Date.now) {}

  find(question: string, minSimilarity: number): CacheHit | null {
    this.dropExpired();
    const exact = this.entries.get(normalizeQuestion(question));
    if (exact) return { level: 'exato', answer: exact, similarity: 1 };
    const similar = mostSimilar(question, this.entries.values(), minSimilarity);
    return similar && { level: 'semantico', answer: similar.match, similarity: similar.similarity };
  }

  /**
   * `version` é a do documento quando a resposta começou a ser gerada. Se mudou
   * nesse meio-tempo, a resposta já nasceu velha: não guarda, e devolve false.
   */
  save(answer: Answer, version: number, ttlMs: number): boolean {
    if (version !== this.version(answer.documentId)) return false;
    this.entries.set(normalizeQuestion(answer.question), { ...answer, expiresAt: this.now() + ttlMs });
    return true;
  }

  version(documentId: string) {
    return this.versions.get(documentId) ?? 1;
  }

  /** O documento mudou: apaga as respostas que saíram dele, e só elas. */
  documentChanged(documentId: string): number {
    this.versions.set(documentId, this.version(documentId) + 1);
    let removed = 0;
    for (const [key, entry] of this.entries) if (entry.documentId === documentId && this.entries.delete(key)) removed += 1;
    return removed;
  }

  clear() {
    this.entries.clear();
  }

  state(): LabCacheState {
    this.dropExpired();
    const count = new Map<string, number>();
    for (const { documentId } of this.entries.values()) count.set(documentId, (count.get(documentId) ?? 0) + 1);
    return {
      answers: this.entries.size,
      documents: Object.entries(DOCUMENTS).map(([id, name]) => ({ id, name, answers: count.get(id) ?? 0, version: this.version(id) })),
    };
  }

  private dropExpired() {
    const now = this.now();
    for (const [key, entry] of this.entries) if (entry.expiresAt <= now) this.entries.delete(key);
  }
}
