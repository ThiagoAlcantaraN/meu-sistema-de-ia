/** As duas filas da pipeline: documentos a indexar (no banco) e perguntas sem resposta no cache (na memória). */
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../server/app';
import { pool } from '../../server/db/pool';
import { enqueueDocuments, startDocumentWorker } from '../../server/rag/documentQueue';
import { SLOTS } from '../../server/rag/questionQueue';
import type { QuestionQueueState } from '../../src/shared/types/pipelineQueue';
import { fake, json } from '../support/fakeApis';
import { asOwner } from '../support/owner';
import { documentJobs, finishedJob } from '../support/queue';

const app = createApp();
const doc = (name: string, rawContent = `## ${name}\n\nTexto do documento ${name}.`) => ({
  kind: 'index' as const,
  title: name,
  input: {
    title: name,
    fileName: `${name}.md`,
    sourceType: 'md' as const,
    rawContent,
    defaultProfile: 'Público Interno' as const,
    chunkSize: 400,
    chunkOverlap: 50,
  },
});
const types = (job: { events: { type: string }[] }) => job.events.map((e) => e.type);
const quotaUses = async () => Number((await pool!.query('SELECT count(*) AS n FROM rag.quota_uses')).rows[0].n);

beforeEach(async () => {
  await pool!.query('TRUNCATE rag.jobs, rag.quota_uses');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('fila de documentos', () => {
  it('processa um por vez, na ordem de chegada, e registra cada etapa', async () => {
    const ids = await enqueueDocuments([doc('primeiro'), doc('segundo'), doc('terceiro')], null);
    const jobs = await Promise.all(ids.map((id) => finishedJob(app, id)));
    for (const job of jobs) {
      expect(types(job)).toEqual(['entrou', 'pegou', 'parse', 'chunking', 'embedding', 'gravacao', 'pronto']);
      expect(job.result).toMatchObject({ created: true, chunks: 1 });
    }
    const at = (i: number, type: string) => Date.parse(jobs[i].events.find((e) => e.type === type)!.at);
    expect(at(1, 'pegou')).toBeGreaterThanOrEqual(at(0, 'pronto'));
    expect(at(2, 'pegou')).toBeGreaterThanOrEqual(at(1, 'pronto'));
  });

  it('falhou uma vez: volta para a fila e termina', async () => {
    let calls = 0;
    fake.cohere = () => (++calls === 1 ? json({ message: 'indisponível' }, 500) : undefined);
    const [id] = await enqueueDocuments([doc('instavel')], null);
    const job = await finishedJob(app, id);
    expect(job).toMatchObject({ status: 'done', attempts: 2 });
    expect(types(job)).toContain('falhou');
  });

  it('falhou 3 vezes: vai para a DLQ, a cota volta e a fila segue para o próximo', async () => {
    fake.cohere = () => (JSON.stringify(fake.cohereCalls.at(-1)).includes('quebrado') ? json({ message: 'segredo interno' }, 500) : undefined);
    const bad = await asOwner(request(app).post('/api/rag/documents')).send(doc('quebrado').input);
    const [good] = await enqueueDocuments([doc('bom')], null);
    const dead = await finishedJob(app, bad.body.jobId);
    expect(dead).toMatchObject({ status: 'dead', attempts: 3 });
    expect(types(dead).at(-1)).toBe('dlq');
    expect(JSON.stringify(dead)).not.toContain('segredo interno');
    expect((await finishedJob(app, good)).status).toBe('done');
    // A cota volta logo depois de o trabalho ser encerrado.
    await vi.waitFor(async () => expect(await quotaUses()).toBe(0));
  });

  it('o servidor caiu no meio: o trabalho é retomado, sem duplicar o documento', async () => {
    const [id] = await enqueueDocuments([doc('retomado')], null);
    await finishedJob(app, id);
    // Como ficaria se ele caísse depois de gravar o documento e antes de dar o trabalho por pronto.
    await pool!.query("UPDATE rag.jobs SET status = 'processing', finished_at = NULL, payload = $2, lease_until = now() - interval '1 second' WHERE id = $1", [
      id,
      JSON.stringify(doc('retomado')),
    ]);
    startDocumentWorker();
    expect(await finishedJob(app, id)).toMatchObject({ status: 'done', attempts: 2, result: { created: false } });
    const { rows } = await pool!.query("SELECT count(*)::int AS n FROM rag.documents WHERE file_name = 'retomado.md'");
    expect(rows[0].n).toBe(1);
  });

  it('conteúdo repetido não gasta a cota, e o texto não fica guardado na fila', async () => {
    const send = () => asOwner(request(app).post('/api/rag/documents')).send(doc('repetido').input);
    await finishedJob(app, (await send()).body.jobId);
    expect(await quotaUses()).toBe(1);
    const again = await finishedJob(app, (await send()).body.jobId);
    expect(again.result?.created).toBe(false);
    await vi.waitFor(async () => expect(await quotaUses()).toBe(1));
    const { rows } = await pool!.query('SELECT count(payload)::int AS n FROM rag.jobs');
    expect(rows[0].n).toBe(0);
  });

  it('o dono refaz os marcados pela fila; visitante não', async () => {
    expect((await request(app).post('/api/rag/reindex')).status).toBe(403);
    const { status, body } = await asOwner(request(app).post('/api/rag/reindex'));
    expect(status).toBe(202);
    expect(body.jobIds.length).toBeGreaterThan(1);
    for (const id of body.jobIds) expect(await finishedJob(app, id)).toMatchObject({ kind: 'reindex', status: 'done' });
    expect(await quotaUses()).toBe(1);
  });

  it('apagou o documento: o nome dele sai do histórico', async () => {
    const [id] = await enqueueDocuments([doc('sigiloso')], null);
    const job = await finishedJob(app, id);
    await asOwner(request(app).delete(`/api/rag/documents/${job.documentId}`)).expect(204);
    expect((await documentJobs(app)).some((j) => j.title === 'sigiloso')).toBe(false);
  });
});

describe('fila de perguntas', () => {
  const ask = (n: number, useCache = false) =>
    request(app).post('/api/rag/ask').send({ question: `Qual o texto do documento primeiro? (${n})`, accessProfile: 'Público Interno', useCache });
  const state = async () => (await request(app).get('/api/rag/queue/questions')).body as QuestionQueueState;

  it('só algumas passam ao mesmo tempo; as outras esperam a vez e todas são respondidas', async () => {
    const answers = await Promise.all([1, 2, 3, 4, 5].map((n) => ask(n)));
    expect(answers.map((a) => a.status)).toEqual([200, 200, 200, 200, 200]);
    expect(answers[0].body.route.path).toContain('fila');

    const ran = (await state()).questions.filter((q) => q.question.includes('documento primeiro'));
    expect(ran).toHaveLength(5);
    // Em nenhum instante houve mais do que SLOTS perguntas depois da fila.
    const spans = ran.map((q) => ({ from: Date.parse(q.steps.find((s) => s.node === 'buscar')!.startedAt), to: Date.parse(q.steps.at(-1)!.endedAt!) }));
    for (const s of spans) expect(spans.filter((o) => o.from < s.from && o.to > s.from + 1).length).toBeLessThan(SLOTS);
  });

  it('uma falha devolve a vaga', async () => {
    fake.cohere = () => json({ message: 'indisponível' }, 500);
    const failed = await Promise.all([1, 2, 3, 4].map((n) => ask(n)));
    expect(failed.every((r) => r.status === 502)).toBe(true);
    fake.cohere = () => undefined;
    expect((await ask(9)).status).toBe(200);
    expect((await state()).questions.some((q) => q.running)).toBe(false);
  });

  it('quem o cache responde não entra na fila, e a tela lista o que está guardado', async () => {
    await ask(20, true);
    const { body } = await ask(20, true);
    expect(body.route.cache.status).toBe('hit');
    expect(body.route.path).not.toContain('fila');
    const { entries } = (await request(app).get('/api/rag/cache')).body;
    expect(entries[0]).toMatchObject({ hits: 1, valid: true });
    expect(entries[0]).not.toHaveProperty('answer');
  });
});
