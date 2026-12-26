import { describe, expect, it } from 'vitest';
import { documentItem, groupRounds, positionAt, questionItem, timeIn } from '../../src/modules/rag/engine/queueRounds';
import type { DocumentJob, JobEventType } from '../../src/shared/types/pipelineQueue';

const T0 = Date.parse('2026-12-26T12:00:00Z');
const iso = (ms: number) => new Date(T0 + ms).toISOString();
const job = (id: string, status: DocumentJob['status'], events: [number, JobEventType][], attempts = 1): DocumentJob => ({
  id, kind: 'index', title: id, status, attempts, documentId: null, result: { created: true, chunks: 3 },
  events: events.map(([ms, type]) => ({ at: iso(ms), type })),
});
const DONE = job('a', 'done', [[0, 'entrou'], [100, 'pegou'], [110, 'parse'], [200, 'embedding'], [900, 'gravacao'], [1000, 'pronto']]);

describe('onde o documento está em cada instante', () => {
  it('fila, worker e pronto', () => {
    const item = documentItem(DONE);
    expect(positionAt(item, T0 - 1)).toBeNull();
    expect(positionAt(item, T0 + 50)?.lane).toBe('fila');
    expect(positionAt(item, T0 + 500)).toMatchObject({ lane: 'worker', label: 'Embeddings' });
    expect(positionAt(item, T0 + 1000)?.lane).toBe('pronto');
    expect(timeIn(item, 'wait', 0)).toBe(100);
    expect(timeIn(item, 'work', 0)).toBe(900);
  });

  it('falhou: volta para a fila; na última, vai para a DLQ', () => {
    const item = documentItem(job('b', 'dead', [[0, 'entrou'], [10, 'pegou'], [50, 'falhou'], [150, 'pegou'], [200, 'falhou'], [201, 'dlq']], 2));
    expect(positionAt(item, T0 + 100)?.lane).toBe('fila');
    expect(positionAt(item, T0 + 175)?.lane).toBe('worker');
    expect(positionAt(item, T0 + 300)?.lane).toBe('dlq');
  });

  it('ainda no worker: não tem fim', () => {
    const item = documentItem(job('c', 'processing', [[0, 'entrou'], [10, 'pegou']]));
    expect(item.final).toBeNull();
    expect(positionAt(item, T0 + 60_000)?.lane).toBe('worker');
  });
});

it('junta em uma rodada quem se cruzou no tempo, da mais nova para a mais antiga', () => {
  // Como o servidor manda: o mais novo primeiro. 'b' chegou no mesmo milissegundo que 'a', depois dele.
  const b = job('b', 'done', [[0, 'entrou'], [1000, 'pegou'], [1500, 'pronto']]);
  const c = job('c', 'done', [[60_000, 'entrou'], [60_001, 'pegou'], [60_500, 'pronto']]);
  const items = [c, b, DONE].map(documentItem);
  expect(groupRounds(items, T0).map((r) => r.items.map((i) => i.title))).toEqual([['c'], ['a', 'b']]);
});

it('pergunta respondida pelo cache não passa pela raia da fila', () => {
  const item = questionItem({
    id: 'q', question: 'Prazo?', accessProfile: 'Público Interno', running: false, verdict: 'passed', cache: { status: 'hit', kind: 'exact' },
    steps: [{ node: 'analisar', startedAt: iso(0), endedAt: iso(300) }, { node: 'cache', startedAt: iso(300), endedAt: iso(320) }],
  });
  expect(item.phases.some((p) => p.lane === 'fila')).toBe(false);
  expect(positionAt(item, T0 + 400)).toMatchObject({ lane: 'pronto', label: 'Resposta do cache' });
});
