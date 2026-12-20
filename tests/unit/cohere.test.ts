import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { embedTexts, rerank } from '../../server/ai/cohere';
import { fake, json } from '../support/fakeApis';

describe('cliente da Cohere', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('divide os textos em lotes de 96 e mantém a ordem', async () => {
    const texts = Array.from({ length: 200 }, (_, i) => `t${i}`);
    const vectors = await embedTexts(texts, 'search_document');
    expect(fake.cohereCalls.map((c) => (c.body.texts as string[]).length)).toEqual([96, 96, 8]);
    expect(vectors).toHaveLength(200);
    expect(vectors[199]).toEqual((await embedTexts(['t199'], 'search_document'))[0]);
  });

  it('diz à Cohere se o texto é documento ou pergunta', async () => {
    await embedTexts(['x'], 'search_query');
    expect(fake.cohereCalls[0].body.input_type).toBe('search_query');
  });

  it('no limite por minuto (429), espera o que a API pediu e tenta de novo', async () => {
    let attempts = 0;
    fake.cohere = () => (++attempts === 1 ? json({ message: 'limite' }, 429, { 'retry-after': '7' }) : undefined);
    const pending = embedTexts(['oi'], 'search_query');
    await vi.advanceTimersByTimeAsync(6_900);
    expect(attempts).toBe(1);
    await vi.advanceTimersByTimeAsync(200);
    await pending;
    expect(attempts).toBe(2);
  });

  it('falha de rede: tenta mais duas vezes e depois desiste com um erro claro', async () => {
    fake.cohere = () => Promise.reject(new TypeError('fetch failed'));
    await expect(embedTexts(['oi'], 'search_query')).rejects.toThrow('não respondeu depois de 3 tentativas');
    expect(fake.cohereCalls).toHaveLength(3);
  });

  it('erro de requisição (400) não é repetido', async () => {
    fake.cohere = () => json({ message: 'texto inválido' }, 400);
    await expect(embedTexts(['oi'], 'search_query')).rejects.toThrow('respondeu 400: texto inválido');
    expect(fake.cohereCalls).toHaveLength(1);
  });

  it('o rerank devolve os índices na ordem de relevância', async () => {
    const ranked = await rerank('prazo de reembolso', ['férias coletivas', 'o prazo do reembolso é 30 dias'], 2);
    expect(ranked.map((r) => r.index)).toEqual([1, 0]);
  });
});
