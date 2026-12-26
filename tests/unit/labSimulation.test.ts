/** A simulação inteira, e a garantia de que ela não chama nenhuma API. */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOPICS, buildQuestions } from '../../server/lab/dataset';
import { resetLab, simulationState, startSimulation, stopSimulation } from '../../server/lab/simulation';
import type { LabOptions } from '../../src/shared/types/lab';

const options = (changes: Partial<LabOptions> = {}): LabOptions => ({ size: 100, workers: 5, useQueue: true, ...changes });
const simulate = async (changes?: Partial<LabOptions>) => {
  await (await startSimulation(options(changes))).finished;
  return simulationState().run!;
};

afterEach(async () => {
  await resetLab();
  vi.restoreAllMocks();
});

describe('nenhuma API de verdade', () => {
  it('com e sem fila, a simulação não abre conexão nem usa fetch', async () => {
    const block = () => {
      throw new Error('A simulação tentou usar a rede.');
    };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(block);
    const socketSpy = vi.spyOn(net.Socket.prototype, 'connect').mockImplementation(block);
    expect((await simulate()).status).toBe('concluida');
    expect((await simulate({ useQueue: false })).status).toBe('concluida');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(socketSpy).not.toHaveBeenCalled();
  });

  it('o código do laboratório não importa IA, banco, a pipeline real nem módulo de rede', () => {
    const root = process.cwd();
    const seen = new Set<string>();
    const external = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const source = fs.readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/\bfetch\s*\(/);
      for (const [, target] of source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        if (target.startsWith('.')) visit(`${path.resolve(path.dirname(file), target)}.ts`);
        else external.add(target);
      }
    };
    const lab = path.join(root, 'server/lab');
    for (const name of fs.readdirSync(lab)) visit(path.join(lab, name));
    const internal = [...seen].map((f) => path.relative(root, f).replaceAll('\\', '/'));
    expect(internal.filter((f) => !f.startsWith('server/lab/')).sort()).toEqual(['server/config.ts', 'server/study/auth.ts', 'src/shared/types/lab.ts']);
    expect([...external].sort()).toEqual(['dotenv/config', 'express', 'node:crypto']);
  });
});

describe('massa de teste', () => {
  it('tem 40% de perguntas únicas e as outras repetidas ou parecidas', () => {
    const known = new Set(TOPICS.flatMap((t) => t.phrasings));
    for (const size of [10, 100, 1000]) {
      const questions = buildQuestions(size);
      const unique = questions.filter((q) => !known.has(q.text));
      expect(questions).toHaveLength(size);
      expect(unique).toHaveLength(size * 0.4);
      expect(new Set(unique.map((q) => q.text)).size).toBe(unique.length);
    }
  });

  it('é sempre a mesma, e 5% são sorteadas para falhar', () => {
    expect(buildQuestions(1000)).toEqual(buildQuestions(1000));
    const failing = buildQuestions(1000).filter((q) => q.failedAttempts > 0);
    expect(failing).toHaveLength(50);
    expect(failing.filter((q) => q.failedAttempts === Infinity)).toHaveLength(10);
  });
});

describe('com e sem fila', () => {
  it('com fila, todas têm um fim: 990 concluídas e 10 na DLQ', async () => {
    const { metrics } = await simulate({ size: 1000 });
    expect(metrics).toMatchObject({ received: 1000, done: 990, dlq: 10, failed: 50, waiting: 0, processing: 0, refused: 0, timeouts: 0 });
    expect(metrics.duplicatesIgnored).toBeGreaterThan(0);
    // Cada tentativa é uma chamada; reenvio não gera nenhuma a mais.
    expect(metrics.llmCalls).toBe(1000 + metrics.retries);
    expect(simulationState().deadLetters).toHaveLength(10);
    expect(metrics.millionSeconds).toBeCloseTo(1_000_000 / metrics.throughput!);
  });

  it('sem fila, o excesso é recusado e a conta fecha', async () => {
    const { metrics } = await simulate({ size: 1000, workers: 1, useQueue: false });
    expect(metrics.refused).toBeGreaterThan(500);
    expect(metrics.done + metrics.failed).toBe(1000);
    expect(metrics).toMatchObject({ dlq: 0, retries: 0 });
  });

  it('guarda as execuções para comparar', async () => {
    await simulate();
    await simulate({ useQueue: false });
    expect(simulationState().history.map((r) => r.options.useQueue)).toEqual([false, true]);
  });
});

describe('controle', () => {
  it('só uma por vez, mesmo com dois pedidos juntos', async () => {
    const results = await Promise.allSettled([startSimulation(options()), startSimulation(options())]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  });

  it('parar interrompe na hora e libera a próxima', async () => {
    const { finished } = await startSimulation(options({ size: 1000, workers: 1 }));
    await vi.waitFor(() => expect(simulationState().run!.metrics.processing).toBeGreaterThan(0));
    expect(await stopSimulation()).toBe(true);
    await finished;
    const stopped = simulationState().run!;
    expect(stopped.status).toBe('parada');
    expect(stopped.metrics).toMatchObject({ processing: 0, waiting: 0, retrying: 0 });
    expect(await stopSimulation()).toBe(false);
    expect((await simulate({ size: 10 })).status).toBe('concluida');
  });
});
