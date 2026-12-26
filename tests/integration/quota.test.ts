/**
 * Quem pode gastar com a pipeline (server/rag/quota.ts): o dono, 5 por dia;
 * cada visitante, uma vez; todos os visitantes juntos, 7 por dia.
 */
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { pool } from '../../server/db/pool';
import { takeQuota } from '../../server/rag/quota';
import { asOwner } from '../support/owner';
import { finishedJob, idleQueue } from '../support/queue';

const app = createApp();
let n = 0;
/** Cada visitante chega de um IP diferente; o proxy do Azure manda "ip:porta". */
const visitor = (ip: string, port = 50000) => ({ 'X-Forwarded-For': `${ip}:${port}` });
const doc = () => ({ title: `Doc ${++n}`, fileName: `doc-${n}.txt`, rawContent: `Conteúdo número ${n} do teste.` });
const upload = (headers: Record<string, string>) => request(app).post('/api/rag/documents').set(headers).send(doc());
const quotaUses = async () => Number((await pool!.query('SELECT count(*) AS n FROM rag.quota_uses')).rows[0].n);

beforeEach(async () => {
  await idleQueue(app);
  await pool!.query('TRUNCATE rag.quota_uses');
});

describe('visitante, sem login', () => {
  it('analisa um documento uma única vez, mesmo trocando a porta', async () => {
    expect((await upload(visitor('10.0.0.1', 50001))).status).toBe(202);
    const second = await upload(visitor('10.0.0.1', 50002));
    expect(second.status).toBe(429);
    expect(second.body.error).toContain('já fez a sua análise');
  });

  it('o site inteiro para em 7 por dia', async () => {
    for (let i = 1; i <= 7; i++) expect((await upload(visitor(`10.0.1.${i}`))).status).toBe(202);
    const eighth = await upload(visitor('10.0.1.8'));
    expect(eighth.status).toBe(429);
    expect(eighth.body.error).toContain('7 análises de documento de hoje');
  });

  it('dez reservas ao mesmo tempo não passam do limite', async () => {
    // Direto na reserva: a trava do banco é o que impede dois pedidos de passarem juntos.
    // No Postgres embutido dos testes locais as conexões já rodam uma de cada vez, então
    // a corrida só acontece de verdade no CI, com o Postgres do container.
    const tickets = await Promise.all(
      Array.from({ length: 10 }, (_, i) => takeQuota('document', { owner: false, visitor: `visitante-${i}` }))
    );
    expect(tickets.filter((t) => t.ok)).toHaveLength(7);
    expect(await quotaUses()).toBe(7);
  });

  it('se a análise falha, o uso volta', async () => {
    const ticket = await takeQuota('document', { owner: false, visitor: 'quem-falhou' });
    expect(ticket.ok).toBe(true);
    if (ticket.ok) await ticket.release();
    expect(await quotaUses()).toBe(0);
  });

  it('pedido recusado antes de gastar não conta', async () => {
    const empty = await request(app).post('/api/rag/documents').set(visitor('10.0.3.1')).send({ title: 'Vazio', rawContent: ' ' });
    expect(empty.status).toBe(400);
    expect((await upload(visitor('10.0.3.1'))).status).toBe(202);
  });

  it('não apaga, não tira da consulta e não reindexa o que já está no banco', async () => {
    const sent = await upload(visitor('10.0.4.1'));
    const { documentId } = await finishedJob(app, sent.body.jobId);
    const who = visitor('10.0.4.2');
    expect((await request(app).delete(`/api/rag/documents/${documentId}`).set(who)).status).toBe(403);
    expect((await request(app).patch(`/api/rag/documents/${documentId}`).set(who).send({ active: false })).status).toBe(403);
    expect((await request(app).post(`/api/rag/documents/${documentId}/reindex`).set(who).send({})).status).toBe(403);
    // Um token falso vale o mesmo que nenhum.
    const forged = { ...who, Authorization: 'Bearer eyJleHAiOjk5OTk5OTk5OTk5OTl9.falso' };
    expect((await request(app).delete(`/api/rag/documents/${documentId}`).set(forged)).status).toBe(403);
  });

  it('a tela sabe quanto resta', async () => {
    const before = (await request(app).get('/api/rag/quota').set(visitor('10.0.5.1'))).body;
    expect(before).toMatchObject({ owner: false, document: { allowed: true, left: 1 }, evals: { allowed: true } });
    await upload(visitor('10.0.5.1'));
    const after = (await request(app).get('/api/rag/quota').set(visitor('10.0.5.1'))).body;
    expect(after.document).toMatchObject({ allowed: false, left: 0 });
    expect(after.evals.allowed).toBe(true);
  });
});

describe('dono, com login', () => {
  it('faz até 5 por dia, e os visitantes não gastam a cota dele', async () => {
    for (let i = 1; i <= 7; i++) await upload(visitor(`10.0.6.${i}`));
    for (let i = 1; i <= 5; i++) expect((await asOwner(upload(visitor('10.0.7.1')))).status).toBe(202);
    const sixth = await asOwner(upload(visitor('10.0.7.1')));
    expect(sixth.status).toBe(429);
    expect(sixth.body.error).toContain('5 análises de documento de hoje');
  });

  it('a mesma cota vale para as rodadas de avaliação', async () => {
    const quota = (await asOwner(request(app).get('/api/rag/quota'))).body;
    expect(quota).toMatchObject({ owner: true, document: { left: 5 }, evals: { left: 5 } });
  });
});
