/**
 * O caminho de uma pergunta no laboratório.
 *
 *   chega → cache (igual ou parecida) → tem: responde na hora, sem fila e sem LLM
 *                                     → já tem outra igual a caminho: espera por ela
 *                                     → não tem: segue
 *   com fila: entra na fila e recebe o ID → um worker processa → guarda no cache → responde
 *   sem fila: disputa uma vaga → espera a resposta com a requisição aberta
 *
 * Com uma das opções desligada, a etapa dela é pulada.
 *
 * Uma instância por simulação. Nada sai da memória, e nada daqui toca na
 * pipeline real (server/rag).
 */
import type { LabMetrics, LabOptions, LabOrigin, LabQuestionStatus, LabQuestionView } from '../../src/shared/types/lab';
import type { Answer, AnswerCache } from './answerCache';
import { labConfig } from './config';
import type { LabQuestion } from './dataset';
import { DirectProcessor, RefusedError, WaitTimeoutError } from './directProcessor';
import { fakeLlm } from './fakeLlm';
import { ProcessedIds } from './idempotency';
import { InFlight } from './inFlight';
import { hasPersonalData } from './personalData';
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
  private inFlight = new InFlight();
  private direct: DirectProcessor;
  private touches = 0;
  private retries = 0;
  private duplicatesIgnored = 0;
  private llmCalls = 0;

  constructor(
    private readonly runId: string,
    private readonly options: LabOptions,
    private readonly queue: LabQueue<string>,
    private readonly cache: AnswerCache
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
        onDead: (id, _attempt, error) => this.fail(this.items.get(id)!, 'dlq', error.message),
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

  /** A pergunta chegou. Com fila, resolve assim que o ID pode ser devolvido; sem fila, só com a resposta ou o erro. */
  async receive(question: LabQuestion): Promise<{ id: string }> {
    const id = `${this.runId}-${String(question.index + 1).padStart(4, '0')}`;
    const item: Item = {
      id,
      text: question.text,
      status: 'na-fila',
      origin: null,
      source: null,
      personal: hasPersonalData(question.text),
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
    await this.route(item);
    item.requestMs = performance.now() - item.arrivedAt;
    return { id };
  }

  private usesCache(item: Item) {
    return this.options.useCache && !item.personal;
  }

  private async route(item: Item): Promise<void> {
    if (FINAL.includes(item.status)) return;
    if (this.usesCache(item)) {
      const { minSimilarity } = this.options;
      const hit = this.cache.find(item.text, minSimilarity);
      if (hit) return this.reuse(item, hit.answer, hit.level === 'exato' ? 'cache exato' : 'cache semântico', hit.similarity);

      const same = this.inFlight.find(item.text, minSimilarity);
      if (same) return this.follow(item, same.flight.outcome, same.similarity);
      this.inFlight.open(item.id, item.text);
    }
    this.update(item, { status: 'na-fila' });
    if (this.options.useQueue) await this.queue.publish(item.id, item.id);
    else await this.answerDirect(item);
  }

  /** Espera a resposta de outra pergunta igual. Se ela falhar, o primeiro da espera assume o lugar. */
  private async follow(item: Item, outcome: Promise<Answer | null>, similarity: number) {
    this.update(item, { status: 'aguardando-igual' });
    const answered = outcome.then((answer) => (answer ? this.reuse(item, answer, 'reaproveitada', similarity) : this.route(item)));
    // Com fila, quem perguntou já recebeu o ID e pode ir embora.
    if (this.options.useQueue) return void answered;
    let timer: NodeJS.Timeout | undefined;
    const gaveUp = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        this.fail(item, 'timeout', 'Esperou demais pela resposta de uma pergunta igual (504).');
        resolve();
      }, labConfig.directWaitMs + labConfig.llmMaxMs);
    });
    await Promise.race([answered, gaveUp]);
    clearTimeout(timer);
  }

  private reuse(item: Item, { question, answer }: Answer, origin: LabOrigin, similarity: number) {
    this.update(item, { answer, origin, source: similarity < 1 ? { question, similarity } : null });
    this.finish(item, 'concluida', null);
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
      this.fail(item, status, (error as Error).message);
    }
  }

  private async answer(item: Item, attempt: number) {
    if (this.abort.signal.aborted) throw new Error('Simulação parada.');
    this.update(item, { status: 'processando', attempts: attempt });
    this.llmCalls += 1;
    const { documentId } = item.question;
    const version = this.cache.version(documentId);
    const answer = await fakeLlm(item.question, attempt, version, this.abort.signal);
    this.update(item, { answer, origin: 'LLM' });
    this.finish(item, 'concluida', null);
    if (!this.usesCache(item)) return;
    const result: Answer = { question: item.text, answer, documentId };
    const fresh = this.cache.save(result, version, this.options.ttlSeconds * 1000);
    // Se o documento mudou no caminho, quem esperava pergunta de novo.
    this.inFlight.settle(item.id, fresh ? result : null);
  }

  private update(item: Item, changes: Partial<Item>) {
    if (FINAL.includes(item.status)) return;
    Object.assign(item, changes, { touched: ++this.touches });
  }

  private finish(item: Item, status: LabQuestionStatus, error: string | null) {
    this.update(item, { status, error, ms: performance.now() - item.arrivedAt });
  }

  /** Acabou sem resposta: quem esperava por esta pergunta tenta por conta própria. */
  private fail(item: Item, status: LabQuestionStatus, error: string) {
    this.finish(item, status, error);
    this.inFlight.settle(item.id, null);
  }

  async stop() {
    for (const item of this.items.values()) this.finish(item, 'parada', null);
    this.abort.abort();
    this.inFlight.settleAll();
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
    const byOrigin = (...origins: LabOrigin[]) => done.filter((i) => i.origin && origins.includes(i.origin));
    const averageMs = (list: Item[]) => average(list.map((i) => i.ms!));
    const hits = byOrigin('cache exato', 'cache semântico');
    const throughput = done.length && totalMs > 0 ? done.length / (totalMs / 1000) : null;
    const timeouts = count('timeout');
    const refused = count('recusada');
    return {
      received: items.length,
      waiting: count('na-fila'),
      retrying: count('aguardando-retry'),
      following: count('aguardando-igual'),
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
      exactHits: byOrigin('cache exato').length,
      semanticHits: byOrigin('cache semântico').length,
      reused: byOrigin('reaproveitada').length,
      llmAvoided: done.length - byOrigin('LLM').length,
      personal: items.filter((i) => i.personal).length,
      wrongAnswers: done.filter((i) => !i.answer!.startsWith(i.question.answer)).length,
      avgHitMs: averageMs(hits),
      avgReusedMs: averageMs(byOrigin('reaproveitada')),
      avgLlmMs: averageMs(byOrigin('LLM')),
      avgMs: averageMs(done),
      avgRequestMs: average(items.flatMap((i) => (i.requestMs === null ? [] : [i.requestMs]))),
      totalMs,
      throughput,
      millionSeconds: throughput && !this.options.spread ? 1_000_000 / throughput : null,
    };
  }

  questions(limit: number, status?: LabQuestionStatus): LabQuestionView[] {
    return [...this.items.values()]
      .filter((i) => !status || i.status === status)
      .sort((a, b) => b.touched - a.touched)
      .slice(0, limit)
      .map(({ question: _question, arrivedAt: _arrivedAt, requestMs: _requestMs, touched: _touched, ...view }) => view);
  }
}
