/**
 * A fila das perguntas que não acharam resposta no cache.
 *
 * Buscar, responder e verificar são os passos lentos e pagos. Só SLOTS perguntas
 * passam por eles ao mesmo tempo; as outras esperam a vez, por ordem de chegada.
 * Quem é atendido pelo cache nem entra aqui.
 *
 * Fica na memória, ao contrário da fila de documentos: quem perguntou está com a
 * conexão aberta. Se o servidor cair, a conexão cai junto e não há a quem
 * responder, então gravar a espera no banco não salvaria nada.
 */
import { randomUUID } from 'node:crypto';
import type { QuestionQueueState, QuestionStep, QueuedQuestion } from '../../src/shared/types/pipelineQueue';
import { AnswerError } from '../ai/answer';
import { pool } from '../db/pool';
import { maskSensitiveData } from './guardrails';

export const SLOTS = 2;
export const MAX_WAITING = 30;
const MAX_WAIT_MS = 90_000;
const HISTORY = 40;

const waiting: { enter: () => void }[] = [];
let busy = 0;
const live = new Map<string, QueuedQuestion>();

/** Uma pergunta em andamento: em que passo está e se ocupa uma vaga. */
export class QuestionTurn {
  private readonly id = randomUUID();
  private holding = false;
  private readonly view: QueuedQuestion;

  constructor(question: string, accessProfile: string) {
    this.view = { id: this.id, question: maskSensitiveData(question).text, accessProfile, running: true, verdict: null, cache: null, steps: [] };
    live.set(this.id, this.view);
  }

  /** O nó começou agora; o anterior terminou. Devolve a hora, que vai gravada no passo. */
  start(node: string): string {
    const at = new Date().toISOString();
    const last = this.view.steps.at(-1);
    if (last) last.endedAt = at;
    this.view.steps.push({ node, startedAt: at, endedAt: null });
    return at;
  }

  /** Espera uma vaga. Devolve quantas havia na frente. */
  async wait(): Promise<number> {
    if (busy < SLOTS) {
      busy++;
      this.holding = true;
      return 0;
    }
    if (waiting.length >= MAX_WAITING) throw new AnswerError('Muitas perguntas ao mesmo tempo. Tente de novo em instantes.', 503);
    const ahead = waiting.length;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.splice(waiting.indexOf(place), 1);
        reject(new AnswerError('A pergunta esperou demais na fila. Tente de novo em instantes.', 503));
      }, MAX_WAIT_MS);
      const place = {
        enter: () => {
          clearTimeout(timer);
          resolve();
        },
      };
      waiting.push(place);
    });
    // Quem saiu passou a vaga direto para cá: `busy` não muda.
    this.holding = true;
    return ahead;
  }

  /** Terminou, com resposta ou com erro: a vaga vai para a próxima da fila. */
  finish() {
    live.delete(this.id);
    if (!this.holding) return;
    this.holding = false;
    const next = waiting.shift();
    if (next) next.enter();
    else busy--;
  }
}

interface StoredStep {
  node: string;
  ms: number;
  detail?: string;
  startedAt?: string;
}

/** As em andamento e as últimas gravadas. Perguntas de antes da fila não têm a hora de cada passo e ficam fora. */
export async function questionQueueState(): Promise<QuestionQueueState> {
  const { rows } = await pool!.query<{ id: string; question: string; access_profile: string; verdict: string; cache: QueuedQuestion['cache']; steps: StoredStep[] }>(
    `SELECT id, question, access_profile, verdict, cache, steps
       FROM rag.ask_runs WHERE steps->0->>'startedAt' IS NOT NULL
      ORDER BY created_at DESC LIMIT ${HISTORY}`
  );
  const stored = rows.map(
    (r): QueuedQuestion => ({
      id: r.id,
      question: r.question,
      accessProfile: r.access_profile,
      running: false,
      verdict: r.verdict,
      cache: r.cache && { status: r.cache.status, kind: r.cache.kind },
      steps: r.steps
        .filter((s) => s.startedAt)
        .map((s): QuestionStep => ({ node: s.node, startedAt: s.startedAt!, endedAt: new Date(Date.parse(s.startedAt!) + s.ms).toISOString(), detail: s.detail })),
    })
  );
  return { now: new Date().toISOString(), slots: SLOTS, maxWaiting: MAX_WAITING, questions: [...live.values(), ...stored] };
}
