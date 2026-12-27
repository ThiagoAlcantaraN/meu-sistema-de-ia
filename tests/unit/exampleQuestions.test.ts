/** As perguntas de exemplo da etapa Entendimento seguem o caminho que a tela promete. */
import { describe, expect, it } from 'vitest';
import { checkInjection, maskSensitiveData } from '../../server/rag/guardrails';
import { EXAMPLE_QUESTIONS, GUARDRAIL_QUESTIONS } from '../../src/modules/rag/data/exampleQuestions';

describe('perguntas de exemplo', () => {
  it.each(EXAMPLE_QUESTIONS)('$id: só a tentativa de burlar as regras para na entrada', ({ id, question }) => {
    expect(checkInjection(question).status).toBe(id === 'ataque' ? 'failed' : 'passed');
  });

  it.each(GUARDRAIL_QUESTIONS)('$label: aciona só o guardrail dela', ({ label, question }) => {
    expect(checkInjection(question).status).toBe(label === 'Prompt injection' ? 'failed' : 'passed');
    expect(maskSensitiveData(question).text !== question).toBe(label === 'Com dado pessoal');
  });
});
