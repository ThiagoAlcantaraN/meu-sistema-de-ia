import { describe, expect, it } from 'vitest';
import { checkCitations, checkInjection, maskSensitiveData, MIN_RERANK_SCORE } from '../../server/rag/guardrails';
import { PLANTED, RECORDED_GUARDED } from '../../src/modules/rag/data/guardrailExample';
import { admittedGaps, citedSources } from '../../src/modules/rag/engine/guardrailCases';

/** A tela conta o que cada guardrail faz: aqui as regras de verdade confirmam. */
describe('os guardrails na pergunta de exemplo', () => {
  const { question, answer, scores, claims } = RECORDED_GUARDED;

  it('a pergunta de exemplo passa, e os erros plantados são pegos', () => {
    expect(checkInjection(question).status).toBe('passed');
    expect(checkInjection(PLANTED.injection.input).status).toBe('failed');
    expect(maskSensitiveData(question).text).toBe(question);
    expect(maskSensitiveData(PLANTED.pii.input).text).toBe(PLANTED.pii.output);
    expect(Math.min(...scores)).toBeGreaterThanOrEqual(MIN_RERANK_SCORE);
    expect(PLANTED.relevance.best).toBeLessThan(MIN_RERANK_SCORE);
  });

  it('a citação trocada por uma fonte que não existe reprova', () => {
    expect(checkCitations(answer, scores.length).status).toBe('passed');
    expect(citedSources(answer)).toEqual({ total: 10, sources: [1, 3] });
    const fake = answer.replace('[Fonte 1]', `[Fonte ${PLANTED.citations.fakeSource}]`);
    expect(checkCitations(fake, scores.length).status).toBe('failed');
  });

  it('o número trocado estava na resposta certa', () => {
    expect(answer).toContain(PLANTED.faithfulness.right);
    expect(claims).toHaveLength(PLANTED.faithfulness.total);
  });

  it('separa o que a resposta admitiu não saber', () => {
    expect(admittedGaps(answer)).toHaveLength(2);
    expect(admittedGaps('**O que os trechos não informam:**\n\n- Tarifas [Fonte 2].\n\nFim')).toEqual(['Tarifas.']);
    expect(admittedGaps('A taxa é 1,79% [Fonte 1].')).toEqual([]);
  });
});
