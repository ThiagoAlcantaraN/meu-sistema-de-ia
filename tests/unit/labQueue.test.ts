/** A fila do laboratório: ack, retry, DLQ e idempotência, e o modo sem fila. */
import { describe, expect, it, vi } from 'vitest';
import { DirectProcessor, RefusedError, WaitTimeoutError } from '../../server/lab/directProcessor';
import { ProcessedIds } from '../../server/lab/idempotency';
import { MemoryQueue } from '../../server/lab/memoryQueue';
import { startWorkers, type WorkerJob } from '../../server/lab/worker';

const options = { count: 1, prefetch: 2, maxAttempts: 3, retryDelaysMs: [5, 15] };
const drained = (queue: MemoryQueue<string>) =>
  vi.waitFor(async () => expect(await queue.stats()).toMatchObject({ ready: 0, delayed: 0, unacked: 0 }));

async function run(job: WorkerJob<string>, ids: string[]) {
  const queue = new MemoryQueue<string>();
  await startWorkers(queue, job, new ProcessedIds(), options);
  for (const id of ids) await queue.publish(id, id);
  await drained(queue);
  return queue;
}

describe('ack', () => {
  it('só sai depois de processar', async () => {
    const queue = new MemoryQueue<string>();
    let finish = () => {};
    await startWorkers(queue, { process: () => new Promise((r) => (finish = r)) }, new ProcessedIds(), options);
    await queue.publish('a', 'a');
    expect(await queue.stats()).toMatchObject({ ready: 0, unacked: 1 });
    finish();
    await drained(queue);
  });

  it('worker que cai antes do ack devolve a mensagem para outro', async () => {
    const queue = new MemoryQueue<string>();
    const first = await queue.consume(() => new Promise(() => {}), 1);
    await queue.publish('a', 'a');
    const received: string[] = [];
    await queue.consume(async (d) => {
      received.push(d.message.id);
      await d.ack();
    }, 1);
    await first.stop();
    await drained(queue);
    expect(received).toEqual(['a']);
  });

  it('um worker nunca segura mais do que o prefetch', async () => {
    let active = 0;
    let peak = 0;
    const process = async () => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
    };
    await run({ process }, Array.from({ length: 20 }, (_, i) => `m${i}`));
    expect(peak).toBe(options.prefetch);
  });
});

describe('retry e DLQ', () => {
  it('falhou duas vezes, passa na terceira, com espera crescente', async () => {
    const at: number[] = [];
    const queue = await run(
      {
        process: async (_id, attempt) => {
          at.push(performance.now());
          if (attempt < 3) throw new Error('falha');
        },
      },
      ['a']
    );
    expect(at).toHaveLength(3);
    // Cada espera dura pelo menos o configurado (com 1 ms de folga do relógio); com o computador ocupado, pode durar mais.
    options.retryDelaysMs.forEach((delay, i) => expect(at[i + 1] - at[i]).toBeGreaterThanOrEqual(delay - 1));
    expect((await queue.stats()).dead).toBe(0);
  });

  it('falhou três vezes, vai para a DLQ com o motivo e não trava as outras', async () => {
    const done: string[] = [];
    let attempts = 0;
    const queue = await run(
      {
        process: async (id) => {
          if (id !== 'ruim') return void done.push(id);
          attempts++;
          throw new Error('nunca funciona');
        },
      },
      ['ruim', 'b', 'c']
    );
    expect(attempts).toBe(3);
    expect(done.sort()).toEqual(['b', 'c']);
    expect(await queue.deadLetters()).toMatchObject([{ message: { id: 'ruim', attempt: 3 }, reason: 'nunca funciona' }]);
  });
});

describe('idempotência', () => {
  it('o mesmo ID entregue várias vezes, juntas ou depois, é processado uma vez', async () => {
    const process = vi.fn(() => new Promise<void>((r) => setTimeout(r, 5)));
    const onDuplicate = vi.fn();
    const queue = await run({ process, onDuplicate }, ['a', 'a', 'a']);
    await queue.publish('a', 'a');
    await drained(queue);
    expect(process).toHaveBeenCalledTimes(1);
    expect(onDuplicate).toHaveBeenCalledTimes(3);
  });

  it('o reenvio do que já foi para a DLQ também é ignorado', async () => {
    const process = vi.fn(async () => {
      throw new Error('falha');
    });
    const queue = await run({ process }, ['a']);
    await queue.publish('a', 'a');
    await drained(queue);
    expect(process).toHaveBeenCalledTimes(3);
  });

  it('a reserva de um worker que morreu vence', () => {
    const processed = new ProcessedIds(1000);
    expect(processed.claim('a', 0)).toBe('new');
    expect(processed.claim('a', 999)).toBe('busy');
    expect(processed.claim('a', 1001)).toBe('new');
  });
});

describe('sem fila', () => {
  it('atende até a capacidade, segura alguns, recusa o excesso e desiste de quem espera demais', async () => {
    const direct = new DirectProcessor({ capacity: 1, backlog: 2, waitMs: 30 });
    const work = (ms: number) => () => new Promise<string>((r) => setTimeout(() => r('ok'), ms));
    const results = await Promise.allSettled([direct.run(work(10)), direct.run(work(60)), direct.run(work(1)), direct.run(work(1))]);
    expect(results.map((r) => (r.status === 'fulfilled' ? r.value : r.reason.constructor))).toEqual(['ok', 'ok', WaitTimeoutError, RefusedError]);
    // As vagas voltam: o processador continua atendendo.
    expect(await direct.run(work(1))).toBe('ok');
  });
});
