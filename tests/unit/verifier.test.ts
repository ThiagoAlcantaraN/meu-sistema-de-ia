import { describe, expect, it } from 'vitest';
import { verifyFaithfulness } from '../../server/rag/guardrails';
import { claim, fake } from '../support/fakeApis';

const input = {
  question: 'Medi 500 ms no p99. Está dentro da meta?',
  answer: 'Não: a meta é 420 ms [Fonte 1].',
  sources: [{ content: 'p99 <= 420 ms', sectionHeading: 'SLO', documentTitle: 'Gateway Pix' }],
};

describe('verificador de fidelidade', () => {
  it('aprova quando todas as afirmações têm apoio', async () => {
    fake.claude.verification = () => ({ claims: [claim(true), claim(true)] });
    const result = await verifyFaithfulness(input);
    expect(result.check.status).toBe('passed');
    expect(result.faithfulness).toBe(1);
  });

  it('uma única afirmação sem apoio reprova a resposta', async () => {
    fake.claude.verification = () => ({ claims: [claim(true), claim(true), claim(false)] });
    const result = await verifyFaithfulness(input);
    expect(result.check.status).toBe('failed');
    expect(result.faithfulness).toBeCloseTo(2 / 3);
  });

  it('manda a pergunta junto: sem ela, um número dado pelo usuário pareceria inventado', async () => {
    await verifyFaithfulness(input);
    expect(fake.claudeCalls[0].text).toContain('PERGUNTA DO USUÁRIO:\n\nMedi 500 ms no p99');
    expect(fake.claudeCalls[0].text).toContain('p99 <= 420 ms');
  });

  it('usa o Haiku e, se ele recusar, refaz com o modelo maior em vez de liberar sem conferir', async () => {
    fake.claude.verification = (r) => (r.model === 'claude-haiku-5-5' ? 'refusal' : { claims: [claim(false)] });
    const result = await verifyFaithfulness(input);
    expect(fake.claudeCalls.map((c) => c.model)).toEqual(['claude-haiku-5-5', 'claude-opus-5-5']);
    expect(result.check.status).toBe('failed');
    expect(result.model).toBe('claude-opus-5-5');
  });

  it('marca como não verificada quando nenhum modelo devolve resultado', async () => {
    fake.claude.verification = () => 'refusal';
    const result = await verifyFaithfulness(input);
    expect(result.check.status).toBe('skipped');
    expect(result.faithfulness).toBeNull();
  });
});
