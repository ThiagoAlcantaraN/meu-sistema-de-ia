/**
 * O worker: recebe da fila, processa e só então dá o ack.
 *
 * Falhou: volta para a fila com espera crescente, até `maxAttempts`; depois, DLQ.
 * Mesmo ID de novo: já processado é descartado; em andamento espera a vez.
 */
import type { ProcessedIds } from './idempotency';
import type { Consumer, Delivery, LabQueue } from './queue';

const BUSY_WAIT_MS = 200;

export interface WorkerJob<T> {
  /** Processa e guarda o resultado; quando a promessa resolve, a mensagem pode sair da fila. */
  process: (body: T, attempt: number) => Promise<void>;
  onRetry?: (body: T, attempt: number, error: Error) => void;
  onDead?: (body: T, attempt: number, error: Error) => void;
  onDuplicate?: (body: T) => void;
}

interface WorkerOptions {
  count: number;
  prefetch: number;
  maxAttempts: number;
  retryDelaysMs: readonly number[];
}

async function handle<T>(delivery: Delivery<T>, job: WorkerJob<T>, processed: ProcessedIds, options: WorkerOptions) {
  const { id, body, attempt } = delivery.message;
  const claim = processed.claim(id);
  if (claim === 'done') {
    job.onDuplicate?.(body);
    return delivery.ack();
  }
  if (claim === 'busy') return delivery.requeue(BUSY_WAIT_MS);

  try {
    await job.process(body, attempt);
  } catch (error) {
    if (attempt >= options.maxAttempts) {
      processed.finish(id);
      job.onDead?.(body, attempt, error as Error);
      return delivery.deadLetter((error as Error).message);
    }
    processed.release(id);
    job.onRetry?.(body, attempt, error as Error);
    return delivery.retry(options.retryDelaysMs[attempt - 1] ?? options.retryDelaysMs.at(-1) ?? 0);
  }
  processed.finish(id);
  return delivery.ack();
}

export function startWorkers<T>(queue: LabQueue<T>, job: WorkerJob<T>, processed: ProcessedIds, options: WorkerOptions): Promise<Consumer[]> {
  return Promise.all(
    Array.from({ length: options.count }, () => queue.consume((delivery) => handle(delivery, job, processed, options), options.prefetch))
  );
}
