/** "Limpar" do bloco de custos: zera a soma da tela, só para o dono, sem apagar o histórico. */
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { pool } from '../../server/db/pool';
import { asOwner } from '../support/owner';

const app = createApp();
const spend = (usd: number) =>
  pool!.query(`INSERT INTO rag.usage_operations (operation, source, events, cost_usd) VALUES ('search', 'pipeline', $1, $2)`, [
    JSON.stringify([
      { stage: 'rerank', provider: 'Cohere', model: 'rerank-v3.5', inputTokens: 0, outputTokens: 0, searchUnits: 1, costUsd: usd },
    ]),
    usd,
  ]);
const costs = async (since?: string) => (await request(app).get('/api/rag/costs').query(since ? { since } : {})).body;
const total = (body: { byModel: { costUsd: number }[] }) => body.byModel.reduce((sum, m) => sum + m.costUsd, 0);
const count = async (table: string) => (await pool!.query(`SELECT count(*)::int AS n FROM rag.${table}`)).rows[0].n;

beforeEach(async () => {
  await pool!.query('TRUNCATE rag.usage_operations, rag.cost_resets, rag.quota_uses');
});

describe('limpar os custos', () => {
  it('zera a soma e volta a contar das próximas chamadas', async () => {
    await spend(0.01);
    expect(total(await costs())).toBeCloseTo(0.01);
    expect((await asOwner(request(app).post('/api/rag/costs/reset'))).status).toBe(200);
    const cleared = await costs();
    expect(cleared.byModel).toEqual([]);
    expect(cleared.byOperation).toEqual([]);
    expect(cleared.resetAt).toBeTruthy();
    await spend(0.002);
    expect(total(await costs())).toBeCloseTo(0.002);
  });

  it('"Nesta visita" também não mostra o que veio antes', async () => {
    const visitStart = new Date(Date.now() - 60_000).toISOString();
    await spend(0.01);
    await asOwner(request(app).post('/api/rag/costs/reset'));
    expect(total(await costs(visitStart))).toBe(0);
  });

  it('não apaga as operações nem devolve a cota do dia', async () => {
    await spend(0.01);
    await pool!.query("INSERT INTO rag.quota_uses (kind, owner, day) VALUES ('document', true, current_date)");
    await asOwner(request(app).post('/api/rag/costs/reset'));
    expect(await count('usage_operations')).toBe(1);
    expect(await count('quota_uses')).toBe(1);
  });

  it('sem o login do dono, recusa e nada muda', async () => {
    await spend(0.01);
    expect((await request(app).post('/api/rag/costs/reset')).status).toBe(403);
    expect(total(await costs())).toBeCloseTo(0.01);
  });
});
