/** A rota do simulador: login, conferência repetida no servidor e o que vai para o modelo. */
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { findContradictions, parseDataset, resolveContradiction, toJsonl } from '../../src/modules/fine-tuning/engine/dataset';
import { fake } from '../support/fakeApis';
import { asOwner } from '../support/owner';

const sample = readFileSync('src/modules/fine-tuning/data/exemplo.jsonl', 'utf8');
const { rows } = parseDataset(sample);
const [conflict] = findContradictions(rows);
const jsonl = toJsonl(resolveContradiction(rows, conflict, conflict.rows[0]));
const app = createApp();
const post = (path: string, body: object) => request(app).post(`/api/fine-tuning/${path}`).send(body);

describe('rota do simulador de fine-tuning', () => {
  it.each(['estimate', 'compare'])('%s responde 401 sem login', async (path) => {
    expect((await post(path, { jsonl })).status).toBe(401);
    expect(fake.claudeCalls).toHaveLength(0);
  });

  it('não roda com contradição, com linha inválida nem sem arquivo', async () => {
    for (const body of [{ jsonl: sample }, { jsonl: `${jsonl}\n{quebrada` }, {}]) {
      expect((await asOwner(post('compare', body))).status).toBe(400);
    }
    expect(fake.claudeCalls).toHaveLength(0);
  });

  it('estima sem chamar o modelo', async () => {
    const { body } = await asOwner(post('estimate', { jsonl }));
    expect(body).toMatchObject({ model: 'claude-haiku-5-5', calls: 10, testCount: 5, trainCount: 11 });
    expect(body.maxCostUsd).toBeGreaterThan(0);
    expect(body.maxCostUsd).toBeLessThan(0.01);
    expect(fake.claudeCalls).toHaveLength(0);
  });

  it('faz duas chamadas por linha de teste, com exemplos só no depois', async () => {
    fake.claude.answer = () => '{"categoria":"escala"}';
    const { status, body } = await asOwner(post('compare', { jsonl }));
    expect(status).toBe(200);
    expect(body.cases).toHaveLength(5);
    expect(body.cases[0].before).toMatchObject({ text: '{"categoria":"escala"}', inputTokens: 1000, outputTokens: 100 });
    expect(fake.claudeCalls).toHaveLength(10);
    expect(fake.claudeCalls.every((c) => c.model === 'claude-haiku-5-5')).toBe(true);
    expect(fake.claudeCalls.filter((c) => c.text.includes('EXEMPLOS'))).toHaveLength(5);
  });

  it('descarta a rodada quando o modelo falha', async () => {
    fake.claude.answer = () => {
      throw new Error('fora do ar');
    };
    expect((await asOwner(post('compare', { jsonl }))).status).toBe(502);
  });
});
