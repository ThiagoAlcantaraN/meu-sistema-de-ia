/** Envio de documentos pela API: do PDF até a busca, e o que é recusado. */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { fake, json } from '../support/fakeApis';
import { makePdf } from '../support/makePdf';
import { asOwner } from '../support/owner';
import { finishedJob } from '../support/queue';

const app = createApp();
// Este arquivo envia vários documentos: entra como o dono. A cota dos visitantes está em quota.test.ts.
const upload = (body: Record<string, unknown>) => asOwner(request(app).post('/api/rag/documents')).send(body);
const documents = async () => (await request(app).get('/api/rag/documents')).body.documents as { id: string; file_name: string }[];

describe('envio de um PDF', () => {
  it('extrai, divide pelos títulos, indexa e responde com o trecho certo', async () => {
    const page = (n: number, lines: string[]) => ['Norma de Compras', ...lines, `Página ${n} de 4`];
    const pdf = makePdf([
      page(1, ['CAPÍTULO I', 'DISPOSIÇÕES GERAIS', 'Esta norma vale para todas as áreas.']),
      page(2, ['CAPÍTULO II', 'DOS PRAZOS', 'O fornecedor deve entregar a mercadoria em até', 'quinze dias corridos.']),
      page(3, ['CAPÍTULO III', 'DAS MULTAS', 'O atraso gera multa de um por cento ao dia.']),
      page(4, ['CAPÍTULO IV', 'DISPOSIÇÕES FINAIS', 'Casos omissos vão para a diretoria.']),
    ]);
    const extracted = await request(app).post('/api/rag/extract-pdf').set('Content-Type', 'application/pdf').send(pdf);
    expect(extracted.body.pages).toBe(4);

    const created = await upload({ title: 'Compras', fileName: 'compras.pdf', sourceType: 'pdf', rawContent: extracted.body.text });
    expect(created.status).toBe(202);
    expect(await finishedJob(app, created.body.jobId)).toMatchObject({ status: 'done', result: { created: true, chunks: 4 } });

    const { body } = await request(app).post('/api/rag/search').send({ query: 'prazo para entregar mercadoria', accessProfile: 'Público Interno' });
    expect(body.hits[0].sectionHeading).toBe('CAPÍTULO II · DOS PRAZOS');
    expect(body.hits[0].content).toContain('em até quinze dias corridos');
  });
});

describe('o que é recusado', () => {
  it('documento vazio', async () => {
    expect((await upload({ title: 'Vazio', rawContent: '   ' })).status).toBe(400);
  });

  it('texto acima de 1 MB', async () => {
    const { status, body } = await upload({ title: 'Grande', rawContent: 'a'.repeat(1_000_001) });
    expect(status).toBe(400);
    expect(body.error).toContain('1 MB');
  });

  it('arquivo que não é PDF na rota de PDF', async () => {
    const { status } = await request(app).post('/api/rag/extract-pdf').set('Content-Type', 'application/pdf').send(Buffer.from('oi'));
    expect(status).toBe(422);
  });

  it('se a Cohere falha no meio, nada fica gravado pela metade', async () => {
    const before = await documents();
    fake.cohere = () => json({ message: 'indisponível' }, 500);
    const sent = await upload({ title: 'Falha', fileName: 'falha.txt', rawContent: 'Texto qualquer.' });
    expect((await finishedJob(app, sent.body.jobId)).status).toBe('dead');
    expect(await documents()).toEqual(before);
  });
});

describe('remover um documento', () => {
  it('some da lista e da busca', async () => {
    const created = await upload({ title: 'Temporário', fileName: 'temp.txt', rawContent: 'O código do cofre é azul.' });
    const { documentId } = await finishedJob(app, created.body.jobId);
    expect((await asOwner(request(app).delete(`/api/rag/documents/${documentId}`))).status).toBe(204);
    expect((await documents()).some((d) => d.file_name === 'temp.txt')).toBe(false);
    const { body } = await request(app).post('/api/rag/search').send({ query: 'código do cofre', accessProfile: 'Público Interno' });
    expect(JSON.stringify(body.hits)).not.toContain('cofre');
  });
});

describe('avaliação (evals)', () => {
  it('mede a busca com os exemplos e não acha vazamento', async () => {
    const samples = await asOwner(request(app).post('/api/rag/samples')).expect(202);
    for (const id of samples.body.jobIds) await finishedJob(app, id);
    const started = await asOwner(request(app).post('/api/rag/evals/runs')).send({ label: 'teste', measureAnswers: true });
    expect(started.status).toBeLessThan(300);

    let run: { status: string; metrics: { access: { leaks: number }; relevantCases: number; answers: { faithfulness: number } } };
    do {
      await new Promise((resolve) => setTimeout(resolve, 50));
      run = (await request(app).get(`/api/rag/evals/runs/${started.body.id}`)).body;
    } while (run.status === 'running');
    expect(run.status).toBe('done');
    expect(run.metrics.access.leaks).toBe(0);
    expect(run.metrics.relevantCases).toBeGreaterThan(5);
    expect(run.metrics.answers.faithfulness).toBe(1);
  });

  it('com gabarito, o juiz dá a nota e só o dono confere', async () => {
    fake.claude.answer = (r) => (r.text.includes('12 anos') ? 'O documento não informa [Fonte 1].' : 'Resposta [Fonte 1].');
    fake.claude.judge = (r) => ({ correct: r.text.includes('12 anos'), reason: 'comparado' });
    const { body } = await asOwner(request(app).post('/api/rag/evals/runs')).send({ label: 'gabarito', golden: 'v01' }).expect(202);
    const load = async () => (await request(app).get(`/api/rag/evals/runs/${body.id}`)).body;
    let run = await load();
    while (run.status === 'running') {
      await new Promise((resolve) => setTimeout(resolve, 50));
      run = await load();
    }
    expect(run).toMatchObject({ status: 'done', progress: 10, config: { golden: 'v01' }, metrics: { answers: { correct: 1, graded: 10 } } });

    const question = 'Meu carro tem 12 anos. Posso dar ele em garantia?';
    const review = `/api/rag/evals/runs/${body.id}/review`;
    await request(app).post(review).send({ question, correct: false }).expect(403);
    await asOwner(request(app).post(review)).send({ question: 'outra', correct: false }).expect(404);
    await asOwner(request(app).post(review)).send({ question, correct: false }).expect(204);
    const reviewed = (await load()).results.find((r: { question: string }) => r.question === question);
    expect(reviewed.answer.graded).toMatchObject({ human: false, judge: { correct: true }, outOfScope: true });
  });
});
