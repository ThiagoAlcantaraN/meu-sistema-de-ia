/**
 * O caminho de uma pergunta no laboratório.
 *
 *   com fila: chega → entra na fila e recebe o ID → um worker processa → resposta guardada
 *   sem fila: chega → disputa uma vaga → espera a resposta com a requisição aberta
 *
 * Uma instância por simulação. Nada sai da memória, e nada daqui toca na
 * pipeline real (server/rag).
 */
import type { LabMetrics, LabOptions, LabQuestionStatus, LabQuestionView } from '../../src/shared/types/lab';
import { labConfig } from './config';
import type { LabQuestion } from './dataset';
import { DirectProcessor, RefusedError, WaitTimeoutError } from './directProcessor';
import { fakeLlm } from './fakeLlm';
import { ProcessedIds } from './idempotency';
import type { LabQueue } from './queue';
import { startWorkers } from './worker';

const FINAL: LabQuestionStatus[] = ['concluida', 'dlq', 'erro', 'timeout', 'recusada', 'parada'];

interface Item extends LabQuestionView {
  question: LabQuestion;
  arrivedAt: number;
  /** Quanto a requisição de quem perguntou ficou aberta. */
  requestMs: number | null;
  /** Ordem da última mudança, para a tela mostrar o que acabou de acontecer. */
  touched: number;
}

export class QuestionService {
  private items = new Map<string, Item>();
  private abort = new AbortController();
  private processed = new ProcessedIds();
  private direct: DirectProcessor;
  private touches = 0;
  private retries = 0;
  private duplicatesIgnored = 0;
  private llmCalls = 0;

  constructor(
    private readonly runId: string,
    private readonly options: LabOptions,
    private readonly queue: LabQueue<string>
  ) {
    this.direct = new DirectProcessor({
      // A mesma capacidade dos workers: o que muda entre os modos é só a fila.
      capacity: options.workers * labConfig.parallelPerWorker,
      backlog: labConfig.directBacklog,
      waitMs: labConfig.directWaitMs,
    });
  }

  async start() {
    if (!this.options.useQueue) return;
    await startWorkers(
      this.queue,
      {
        process: (id, attempt) => this.answer(this.items.get(id)!, attempt),
        onRetry: (id, _attempt, error) => {
          if (this.abort.signal.aborted) return;
          this.retries += 1;
          this.update(this.items.get(id)!, { status: 'aguardando-retry', error: error.message });
        },
        onDead: (id, _attempt, error) => this.finish(this.items.get(id)!, 'dlq', error.message),
        onDuplicate: () => (this.duplicatesIgnored += 1),
      },
      this.processed,
      {
        count: this.options.workers,
        prefetch: labConfig.parallelPerWorker,
        maxAttempts: labConfig.maxAttempts,
        retryDelaysMs: labConfig.retryDelaysMs,
      }
    );
  }

  /** A pergunta chegou. Com fila, resolve assim que ela é enfileirada; sem fila, só com a resposta ou o erro. */
  async receive(question: LabQuestion): Promise<{ id: string }> {
    const id = `${this.runId}-${String(question.index + 1).padStart(4, '0')}`;
    const item: Item = {
      id,
      text: question.text,
      status: 'na-fila',
      origin: null,
      attempts: 0,
      ms: null,
      answer: null,
      error: null,
      question,
      arrivedAt: performance.now(),
      requestMs: null,
      touched: ++this.touches,
    };
    this.items.set(id, item);
    if (this.options.useQueue) await this.queue.publish(id, id);
    else await this.answerDirect(item);
    item.requestMs = performance.now() - item.arrivedAt;
    return { id };
  }

  /** Quem publica pode reenviar por não ter certeza de que chegou. O ID é o mesmo. */
  resend(id: string) {
    return this.queue.publish(id, id);
  }

  private async answerDirect(item: Item) {
    try {
      await this.direct.run(() => this.answer(item, 1));
    } catch (error) {
      const status = error instanceof RefusedError ? 'recusada' : error instanceof WaitTimeoutError ? 'timeout' : 'erro';
      this.finish(item, status, (error as Error).message);
    }
  }

  private async answer(item: Item, attempt: number) {
    if (this.abort.signal.aborted) throw new Error('Simulação parada.');
    this.update(item, { status: 'processando', attempts: attempt });
    this.llmCalls += 1;
    const answer = await fakeLlm(item.question, attempt, this.abort.signal);
    this.update(item, { answer, origin: 'LLM' });
    this.finish(item, 'concluida', null);
  }

  private update(item: Item, changes: Partial<Item>) {
    if (FINAL.includes(item.status)) return;
    Object.assign(item, changes, { touched: ++this.touches });
  }

  private finish(item: Item, status: LabQuestionStatus, error: string | null) {
    this.update(item, { status, error, ms: performance.now() - item.arrivedAt });
  }

  async stop() {
    for (const item of this.items.values()) this.finish(item, 'parada', null);
    this.abort.abort();
    await this.queue.close();
  }

  /** Terminou quando todas têm um fim e não sobrou mensagem para decidir. */
  async idle(): Promise<boolean> {
    for (const item of this.items.values()) if (!FINAL.includes(item.status)) return false;
    const { ready, delayed, unacked } = await this.queue.stats();
    return ready + delayed + unacked === 0;
  }

  metrics(totalMs: number): LabMetrics {
    const items = [...this.items.values()];
    const count = (status: LabQuestionStatus) => items.filter((i) => i.status === status).length;
    const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
    const done = items.filter((i) => i.status === 'concluida');
    const throughput = done.length && totalMs > 0 ? done.length / (totalMs / 1000) : null;
    const timeouts = count('timeout');
    const refused = count('recusada');
    return {
      received: items.length,
      waiting: count('na-fila'),
      retrying: count('aguardando-retry'),
      processing: count('processando'),
      done: done.length,
      failed: this.options.useQueue
        ? items.filter((i) => i.attempts > 1 || i.status === 'aguardando-retry' || i.status === 'dlq').length
        : count('erro') + timeouts + refused,
      dlq: count('dlq'),
      timeouts,
      refused,
      retries: this.retries,
      duplicatesIgnored: this.duplicatesIgnored,
      llmCalls: this.llmCalls,
      avgMs: average(done.map((i) => i.ms!)),
      avgRequestMs: average(items.flatMap((i) => (i.requestMs === null ? [] : [i.requestMs]))),
      totalMs,
      throughput,
      millionSeconds: throughput ? 1_000_000 / throughput : null,
    };
  }

  questions(limit: number, status?: LabQuestionStatus): LabQuestionView[] {
    return [...this.items.values()]
      .filter((i) => !status || i.status === status)
      .sort((a, b) => b.touched - a.touched)
      .slice(0, limit)
      .map(({ id, text, status: s, origin, attempts, ms, answer, error }) => ({ id, text, status: s, origin, attempts, ms, answer, error }));
  }
}
