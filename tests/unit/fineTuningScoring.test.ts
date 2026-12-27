import { describe, expect, it } from 'vitest';
import lastRound from '../../src/modules/fine-tuning/data/lastRound.json';
import { FIELDS } from '../../src/modules/fine-tuning/engine/dataset';
import { percent, scoreAnswer, summarize, type Answer, type Round } from '../../src/modules/fine-tuning/engine/scoring';

const expected = { categoria: 'escala', estado: 'SP', tipo_clausula: 'alteracao', valor_anterior: null, valor_novo: 3.5, acao_para_empresa: 'REVISAR' };
const right = (text: string) => FIELDS.filter((f) => scoreAnswer(text, expected).correct[f]).length;
const answer = (text: string, changes: Partial<Answer> = {}): Answer => ({ text, inputTokens: 100, outputTokens: 10, costUsd: 0.01, ms: 200, ...changes });

describe('cálculo de acerto', () => {
  it('conta os seis campos quando tudo bate', () => {
    expect(right(JSON.stringify(expected))).toBe(6);
    expect(scoreAnswer(JSON.stringify(expected), expected).validJson).toBe(true);
  });

  it('ignora maiúsculas, mas não troca de tipo nem campo ausente', () => {
    expect(right(JSON.stringify({ ...expected, categoria: 'Escala' }))).toBe(6);
    expect(right(JSON.stringify({ ...expected, valor_novo: '3.5' }))).toBe(5);
    // null esperado e campo ausente não são a mesma coisa.
    const { valor_anterior: _ausente, ...rest } = expected;
    expect(right(JSON.stringify(rest))).toBe(5);
    expect(scoreAnswer(JSON.stringify(rest), expected).validJson).toBe(false);
  });

  it('com bloco de código em volta o JSON é inválido, mas os campos são conferidos', () => {
    const fenced = '```json\n' + JSON.stringify(expected) + '\n```';
    expect(scoreAnswer(fenced, expected).validJson).toBe(false);
    expect(right(fenced)).toBe(6);
  });

  it('texto sem JSON e JSON cortado valem zero', () => {
    for (const text of ['', 'Não sei.', '{"categoria":"escala",']) {
      expect(right(text)).toBe(0);
      expect(scoreAnswer(text, expected).validJson).toBe(false);
    }
  });

  it('resume cada lado sem esconder um depois pior', () => {
    const test = { id: 't', grupo: 'teste' as const, especialista: 'A', entrada: 'x', saida: expected };
    const cases = [
      { test, before: answer(JSON.stringify(expected)), after: answer('nada', { ms: 400 }) },
      { test, before: answer(JSON.stringify({ ...expected, estado: 'RJ' })), after: answer(JSON.stringify(expected)) },
    ];
    expect(summarize(cases, 'before')).toMatchObject({ correctFields: 11, totalFields: 12, correctWithoutAction: 9, totalWithoutAction: 10, validJson: 2, inputTokens: 200, costUsd: 0.02, averageMs: 200 });
    expect(summarize(cases, 'after')).toMatchObject({ correctFields: 6, validJson: 1, averageMs: 300 });
    expect(percent(11, 12)).toBe(92);
    expect(percent(0, 0)).toBe(0);
  });

  it('a rodada da demonstração, quando existe, tem data e respostas de verdade', () => {
    const round = lastRound as Round | null;
    if (!round) return;
    expect(Number.isNaN(Date.parse(round.ranAt))).toBe(false);
    expect(round.cases.length).toBeGreaterThan(0);
    for (const c of round.cases) expect(c.before.outputTokens * c.after.outputTokens).toBeGreaterThan(0);
  });
});
