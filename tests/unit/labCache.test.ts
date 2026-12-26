/** As regras do cache do laboratório, uma a uma. */
import { describe, expect, it, vi } from 'vitest';
import { AnswerCache } from '../../server/lab/answerCache';
import { PERSONAL_QUESTIONS, TOPICS, UNIQUE, type LabQuestion } from '../../server/lab/dataset';
import { MemoryQueue } from '../../server/lab/memoryQueue';
import { hasPersonalData } from '../../server/lab/personalData';
import { QuestionService } from '../../server/lab/questionService';
import { mostSimilar } from '../../server/lab/similarQuestion';
import { similarity, vectorOf } from '../../server/lab/vectors';
import type { LabOptions } from '../../src/shared/types/lab';

const MIN = 0.6;
const matricula = { question: 'Qual o prazo de matrícula?', answer: 'Até 10 de fevereiro.', documentId: 'calendario' };
const biblioteca = { question: 'Qual o horário da biblioteca?', answer: 'Das 8h às 22h.', documentId: 'biblioteca' };

describe('níveis', () => {
  const cache = new AnswerCache();
  cache.save(matricula, 1, 60_000);

  it('exato: ignora maiúsculas, acentos e pontuação', () => {
    expect(cache.find('  QUAL o prazo de MATRICULA ', MIN)).toMatchObject({ level: 'exato', similarity: 1 });
  });

  it('semântico: outras palavras, com a similaridade e a pergunta original', () => {
    const hit = cache.find('Qual é a data limite para fazer a matrícula?', MIN)!;
    expect(hit).toMatchObject({ level: 'semantico', answer: matricula });
    expect(hit.similarity).toBeGreaterThanOrEqual(MIN);
    expect(hit.similarity).toBeLessThan(1);
    // O mínimo é ajustável: mais alto, a mesma pergunta deixa de aproveitar.
    expect(cache.find('Qual é a data limite para fazer a matrícula?', 0.99)).toBeNull();
  });

  it('matrícula e trancamento passam do limite, mas não se confundem', () => {
    const other = 'Qual o prazo de trancamento?';
    expect(similarity(vectorOf(matricula.question)!, vectorOf(other)!)).toBeGreaterThan(MIN);
    expect(cache.find(other, MIN)).toBeNull();
  });

  it('entre todas as perguntas de teste, nenhuma aproveita a resposta de outro assunto', () => {
    const all = [
      ...TOPICS.flatMap((t) => t.phrasings.map((question) => ({ question, answer: t.answer }))),
      ...UNIQUE.map((q) => ({ question: q.text, answer: q.answer })),
    ];
    const wrong = all.flatMap((q) => {
      const others = all.filter((o) => o.answer !== q.answer);
      const hit = mostSimilar(q.question, others, 0.5);
      return hit ? [`${q.question} ← ${hit.match.question}`] : [];
    });
    expect(wrong).toEqual([]);
  }, 30_000);
});

describe('validade e documento', () => {
  it('vence depois do TTL', () => {
    let now = 0;
    const cache = new AnswerCache(() => now);
    cache.save(matricula, 1, 1000);
    now = 999;
    expect(cache.find(matricula.question, MIN)).not.toBeNull();
    now = 1000;
    expect(cache.find(matricula.question, MIN)).toBeNull();
  });

  it('documento mudou: apaga só as respostas dele', () => {
    const cache = new AnswerCache();
    cache.save(matricula, 1, 60_000);
    cache.save(biblioteca, 1, 60_000);
    expect(cache.documentChanged('calendario')).toBe(1);
    expect(cache.find(matricula.question, MIN)).toBeNull();
    expect(cache.find(biblioteca.question, MIN)).not.toBeNull();
  });

  it('resposta que começou antes da mudança não é guardada', () => {
    const cache = new AnswerCache();
    const version = cache.version('calendario');
    cache.documentChanged('calendario');
    expect(cache.save(matricula, version, 60_000)).toBe(false);
    expect(cache.find(matricula.question, MIN)).toBeNull();
  });
});

describe('dado pessoal', () => {
  it('reconhece CPF, e-mail, telefone, cartão e RA, e não atrapalha as perguntas comuns', () => {
    for (const text of [
      ...PERSONAL_QUESTIONS.map((q) => q.text),
      'Meu CPF é 00000000191',
      'Liguem para (11) 90000-0000',
      'Cartão 4111 1111 1111 1111',
      'Minha matrícula nº 20260001 está ativa?',
    ]) {
      expect(hasPersonalData(text), text).toBe(true);
    }
    for (const text of [...TOPICS.flatMap((t) => t.phrasings), ...UNIQUE.map((q) => q.text), 'O semestre 2026 começa em 17/02?']) {
      expect(hasPersonalData(text), text).toBe(false);
    }
  });
});

describe('iguais ao mesmo tempo', () => {
  const options: LabOptions = { size: 100, workers: 5, useQueue: true, useCache: true, spread: false, minSimilarity: MIN, ttlSeconds: 60 };
  const question = (index: number, changes: Partial<LabQuestion> = {}): LabQuestion => ({
    index,
    text: matricula.question,
    documentId: 'calendario',
    answer: matricula.answer,
    llmMs: 20,
    failedAttempts: 0,
    ...changes,
  });
  async function ask(questions: LabQuestion[], { cache = new AnswerCache(), useQueue = true, during = () => {} } = {}) {
    const service = new QuestionService('teste', { ...options, useQueue }, new MemoryQueue(), cache);
    await service.start();
    const received = questions.map((q) => service.receive(q));
    during();
    await vi.waitFor(async () => expect(await service.idle()).toBe(true), 3000);
    await Promise.all(received);
    const metrics = service.metrics(1);
    const views = service.questions(1000);
    await service.stop();
    return { metrics, views };
  }
  const hundred = Array.from({ length: 100 }, (_, i) => question(i));

  it.each([true, false])('100 iguais (fila: %s) viram uma chamada só', async (useQueue) => {
    const { metrics } = await ask(hundred, { useQueue });
    expect(metrics).toMatchObject({ done: 100, llmCalls: 1, reused: 99 });
  });

  it('com dado pessoal, cada uma faz a sua, e nada fica guardado', async () => {
    const cache = new AnswerCache();
    const { metrics } = await ask(hundred.slice(0, 5).map((q) => ({ ...q, text: PERSONAL_QUESTIONS[0].text })), { cache });
    expect(metrics).toMatchObject({ done: 5, llmCalls: 5, personal: 5, llmAvoided: 0 });
    expect(cache.state().answers).toBe(0);
  });

  it('se a primeira vai para a DLQ, outra assume e as demais não ficam presas', async () => {
    const { metrics } = await ask([question(0, { failedAttempts: Infinity }), ...hundred.slice(1, 10)]);
    expect(metrics).toMatchObject({ dlq: 1, done: 9, llmCalls: 4, reused: 8 });
  });

  it('documento muda no meio: quem esperava recebe a versão nova', async () => {
    const cache = new AnswerCache();
    const { views, metrics } = await ask(hundred.slice(0, 3), {
      cache,
      during: () => setTimeout(() => cache.documentChanged('calendario'), 8),
    });
    expect(metrics.llmCalls).toBe(2);
    expect(views.filter((v) => v.answer?.includes('versão 2'))).toHaveLength(2);
    expect(cache.find(matricula.question, MIN)?.answer.answer).toContain('versão 2');
  });
});
