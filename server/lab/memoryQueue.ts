/** A fila na memória do processo: não instala nada e some quando o servidor para. */
import type { Consumer, Delivery, LabMessage, LabQueue, QueueStats } from './queue';

interface Worker<T> {
  handler: (delivery: Delivery<T>) => Promise<void>;
  prefetch: number;
  unacked: Set<LabMessage<T>>;
  active: boolean;
}

export class MemoryQueue<T> implements LabQueue<T> {
  private ready: LabMessage<T>[] = [];
  private delayed = new Map<LabMessage<T>, NodeJS.Timeout>();
  private dead: { message: LabMessage<T>; reason: string }[] = [];
  private workers: Worker<T>[] = [];
  private closed = false;

  async publish(id: string, body: T) {
    if (this.closed) throw new Error('A fila está fechada.');
    this.ready.push({ id, body, attempt: 1 });
    this.dispatch();
  }

  async consume(handler: Worker<T>['handler'], prefetch: number): Promise<Consumer> {
    const worker: Worker<T> = { handler, prefetch, unacked: new Set(), active: true };
    this.workers.push(worker);
    this.dispatch();
    return {
      stop: async () => {
        if (!worker.active) return;
        worker.active = false;
        this.workers = this.workers.filter((w) => w !== worker);
        this.ready.unshift(...worker.unacked);
        worker.unacked.clear();
        this.dispatch();
      },
    };
  }

  async stats(): Promise<QueueStats> {
    return {
      ready: this.ready.length,
      delayed: this.delayed.size,
      unacked: this.workers.reduce((sum, w) => sum + w.unacked.size, 0),
      dead: this.dead.length,
    };
  }

  async deadLetters() {
    return [...this.dead];
  }

  async close() {
    this.closed = true;
    for (const timer of this.delayed.values()) clearTimeout(timer);
    for (const worker of this.workers) worker.active = false;
    this.workers = [];
    this.ready = [];
    this.dead = [];
    this.delayed.clear();
  }

  /** Entrega ao worker mais livre, até acabar a fila ou as vagas. */
  private dispatch() {
    while (!this.closed && this.ready.length > 0) {
      const worker = this.workers
        .filter((w) => w.unacked.size < w.prefetch)
        .sort((a, b) => a.unacked.size - b.unacked.size)[0];
      if (!worker) return;
      const message = this.ready.shift()!;
      worker.unacked.add(message);
      worker.handler(this.delivery(worker, message)).catch((error) => {
        // O worker quebrou sem decidir: sem ack, a mensagem volta.
        console.error('Worker do laboratório quebrou:', (error as Error).message);
        this.settle(worker, message, () => this.ready.push(message));
      });
    }
  }

  /** Só a primeira decisão vale, e só se a mensagem ainda for deste worker. */
  private settle(worker: Worker<T>, message: LabMessage<T>, then: () => void) {
    if (!worker.unacked.delete(message)) return;
    then();
    this.dispatch();
  }

  private later(message: LabMessage<T>, delayMs: number) {
    const timer = setTimeout(() => {
      this.delayed.delete(message);
      this.ready.push(message);
      this.dispatch();
    }, delayMs);
    this.delayed.set(message, timer);
  }

  private delivery(worker: Worker<T>, message: LabMessage<T>): Delivery<T> {
    return {
      message,
      ack: async () => this.settle(worker, message, () => undefined),
      retry: async (delayMs) => this.settle(worker, message, () => this.later({ ...message, attempt: message.attempt + 1 }, delayMs)),
      requeue: async (delayMs) => this.settle(worker, message, () => this.later({ ...message }, delayMs)),
      deadLetter: async (reason) => this.settle(worker, message, () => this.dead.push({ message, reason })),
    };
  }
}
