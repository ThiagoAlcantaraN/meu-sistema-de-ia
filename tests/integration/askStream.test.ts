/** A mesma pergunta, transmitida: o texto chega antes da verificação e some se for reprovado. */
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { pool } from '../../server/db/pool';
import { ingestDocument } from '../../server/rag/ingest';
import type { AskStreamEvent } from '../../src/shared/types/askStream';
import { analysis, claim, fake, json } from '../support/fakeApis';

type Event = AskStreamEvent<{ answer: string; guardrails: { verdict: string }; route: { runId: string; path: string[] } }>;

const app = createApp();
const post = (body: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/rag/ask')
    .set('Accept', 'text/event-stream')
    .send({ question: 'Qual o prazo do reembolso?', accessProfile: 'Público Interno', useCache: false, ...body });

async function stream(body?: Record<string, unknown>): Promise<Event[]> {
  const res = await post(body);
  expect(res.headers['content-type']).toContain('text/event-stream');
  return res.text.split('\n\n').filter(Boolean).map((block) => JSON.parse(block.replace(/^data: /, '')));
}
const textOf = (events: Event[]) => events.map((e) => (e.type === 'text' ? e.text : '')).join('');
const resultOf = (events: Event[]) => {
  const last = events.at(-1)!;
  if (last.type !== 'done') throw new Error(`terminou com ${last.type}`);
  return last.result;
};

beforeAll(async () => {
  await ingestDocument({
    title: 'Política de despesas', fileName: 'despesas.md', sourceType: 'md',
    rawContent: '## Reembolso\n\nO prazo do reembolso é de 30 dias.',
    defaultProfile: 'Público Interno', chunkSize: 400, chunkOverlap: 50,
  });
});

describe('resposta transmitida', () => {
  it('o texto chega em pedaços, antes de a verificação começar', async () => {
    fake.claude.answer = () => 'O prazo é de 30 dias [Fonte 1].';
    const events = await stream();
    expect(events.filter((e) => e.type === 'text').length).toBeGreaterThan(3);
    expect(textOf(events)).toBe('O prazo é de 30 dias [Fonte 1].');
    const lastText = events.map((e) => e.type).lastIndexOf('text');
    expect(events.findIndex((e) => e.type === 'node' && e.node === 'verificar')).toBeGreaterThan(lastText);
    expect(resultOf(events)).toMatchObject({ answer: 'O prazo é de 30 dias [Fonte 1].', guardrails: { verdict: 'passed' } });
  });

  it('avisa cada nó na ordem do caminho e grava a espera pela primeira palavra', async () => {
    const events = await stream();
    const { route } = resultOf(events);
    expect(events.flatMap((e) => (e.type === 'node' ? [e.node] : []))).toEqual(route.path);
    const { rows } = await pool!.query('SELECT steps FROM rag.ask_runs WHERE id = $1', [route.runId]);
    expect(rows[0].steps.find((s: { node: string }) => s.node === 'responder').firstTextMs).toBeGreaterThanOrEqual(0);
  });

  it('do cache: vem pronta, sem rascunho', async () => {
    await stream({ useCache: true });
    const events = await stream({ useCache: true });
    expect(textOf(events)).toBe('');
    expect(resultOf(events).answer).toContain('Resposta de teste');
  });
});

describe('rascunho reprovado', () => {
  it('pelo modelo menor: apaga e transmite a segunda versão', async () => {
    let n = 0;
    fake.claude.answer = () => (n === 0 ? 'Errada [Fonte 1].' : 'Certa [Fonte 1].');
    fake.claude.verification = () => ({ claims: [claim(n++ > 0)] });
    const events = await stream();
    const reset = events.findIndex((e) => e.type === 'reset');
    expect(textOf(events.slice(0, reset))).toBe('Errada [Fonte 1].');
    expect(textOf(events.slice(reset))).toBe('Certa [Fonte 1].');
    expect(resultOf(events).answer).toBe('Certa [Fonte 1].');
  });

  it('pelo maior: o resultado traz o aviso, e não o texto', async () => {
    fake.claude.analysis = (r) => analysis(r, { complexity: 'complexa' });
    fake.claude.answer = () => 'São 90 dias [Fonte 1].';
    fake.claude.verification = () => ({ claims: [claim(false)] });
    const result = resultOf(await stream());
    expect(result.guardrails.verdict).toBe('blocked-output');
    expect(result.answer).not.toContain('90 dias');
  });
});

describe('falhas', () => {
  it('no meio do caminho: termina com um erro sem detalhes do servidor', async () => {
    fake.cohere = () => json({ message: 'segredo interno' }, 400);
    const last = (await stream()).at(-1)!;
    expect(last).toEqual({ type: 'error', error: 'Não foi possível responder agora. Tente de novo em instantes.' });
  });

  it('antes de começar: JSON com o status certo', async () => {
    const res = await post({ question: ' ' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});
