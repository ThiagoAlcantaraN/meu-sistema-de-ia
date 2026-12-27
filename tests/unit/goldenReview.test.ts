import { describe, expect, it } from 'vitest';
import type { EvalCaseResult } from '../../src/modules/rag/api/ragApi';
import { GOLDEN_CASES, GOLDEN_VERSIONS } from '../../src/modules/rag/data/goldenAnswers';
import { changeOf, goldenScore, isRight } from '../../src/modules/rag/engine/goldenReview';

const result = (judge: boolean | null, human: boolean | null = null, faithfulness = 1) =>
  ({ answer: { verdict: 'passed', faithfulness, graded: { judge: { correct: judge, reason: '' }, human } } }) as unknown as EvalCaseResult;

describe('gabarito dos Evals', () => {
  it('a nota da pessoa vale mais que a do juiz', () => {
    expect(isRight(result(true))).toBe(true);
    expect(isRight(result(true, false))).toBe(false);
    expect(isRight(result(null))).toBeNull();
    expect(isRight(undefined)).toBeNull();
  });

  it('conta acertos, concordância e o que a fidelidade deixou passar', () => {
    const results = [result(true), result(true, true), result(true, false), result(false), result(false, null, 0.5), result(null)];
    expect(goldenScore(results)).toEqual({ right: 2, total: 5, reviewed: 2, agreed: 1, faithfulButWrong: 2, rightButBlocked: 0 });
  });

  it('diz o que piorou e o que melhorou', () => {
    expect(changeOf(result(false), result(true))).toBe('piorou');
    expect(changeOf(result(true), result(false))).toBe('melhorou');
    expect(changeOf(result(true), result(true))).toBeNull();
    expect(changeOf(result(true), undefined)).toBeNull();
  });

  it('cada pergunta é única e tem resposta nas duas versões', () => {
    expect(new Set(GOLDEN_CASES.map((c) => c.question)).size).toBe(GOLDEN_CASES.length);
    for (const c of GOLDEN_CASES) for (const v of GOLDEN_VERSIONS) expect(c.golden[v].answer.length).toBeGreaterThan(5);
  });
});
