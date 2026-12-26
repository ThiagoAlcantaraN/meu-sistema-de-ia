/**
 * As perguntas que já estão a caminho da LLM. Quem chega com a mesma pergunta
 * enquanto a resposta não sai espera por ela, em vez de abrir outra chamada:
 * 100 iguais ao mesmo tempo viram uma só.
 */
import type { Answer } from './answerCache';
import { normalizeQuestion } from './normalize';
import { mostSimilar } from './similarQuestion';

interface Flight {
  leaderId: string;
  question: string;
  /** null: não deu certo, e quem esperava precisa tentar de novo. */
  outcome: Promise<Answer | null>;
  settle: (answer: Answer | null) => void;
}

export class InFlight {
  private flights = new Map<string, Flight>();

  find(question: string, minSimilarity: number): { flight: Flight; similarity: number } | null {
    const key = normalizeQuestion(question);
    for (const flight of this.flights.values()) if (normalizeQuestion(flight.question) === key) return { flight, similarity: 1 };
    const similar = mostSimilar(question, this.flights.values(), minSimilarity);
    return similar && { flight: similar.match, similarity: similar.similarity };
  }

  open(leaderId: string, question: string) {
    let settle: Flight['settle'] = () => {};
    const outcome = new Promise<Answer | null>((resolve) => (settle = resolve));
    this.flights.set(leaderId, { leaderId, question, outcome, settle });
  }

  /** Sem efeito para quem não abriu nada. */
  settle(leaderId: string, answer: Answer | null) {
    const flight = this.flights.get(leaderId);
    this.flights.delete(leaderId);
    flight?.settle(answer);
  }

  settleAll() {
    for (const id of [...this.flights.keys()]) this.settle(id, null);
  }
}
