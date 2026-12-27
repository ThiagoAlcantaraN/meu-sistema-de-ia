import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { claudeCost, embedCost, rerankCost } from '../../server/ai/pricing';
import { rateLimit } from '../../server/http/rateLimit';
import { questionKey } from '../../server/rag/answerCache';
import { answerMetrics, firstMatch, stageMetrics, type CaseAnswer } from '../../server/rag/evals';
import { normalizeText, queryTerms, toOrTsQuery } from '../../src/shared/search/textSearch';
import { ACCESS_PROFILES, isChunkAuthorized } from '../../src/shared/rbac/accessControl';
import type { AccessProfile } from '../../src/shared/types/domain';
import { assertLocalDatabase } from '../support/localDatabase';

describe('controle de acesso (RBAC)', () => {
  const expected: Record<AccessProfile, AccessProfile[]> = {
    Cliente: ['Cliente'],
    'Público Interno': ['Cliente', 'Público Interno'],
    Engenharia: ['Cliente', 'Público Interno', 'Engenharia'],
    'Jurídico & Compliance': ['Cliente', 'Público Interno', 'Jurídico & Compliance'],
    'Diretoria & Segurança': ['Cliente', 'Público Interno', 'Engenharia', 'Jurídico & Compliance', 'Diretoria & Segurança'],
  };

  it.each(ACCESS_PROFILES)('%s lê só o que pode', (profile) => {
    expect(ACCESS_PROFILES.filter((p) => isChunkAuthorized(profile, p))).toEqual(expected[profile]);
  });

  it('perfil desconhecido cai no mais restrito', () => {
    expect(isChunkAuthorized('Invasor' as AccessProfile, 'Engenharia')).toBe(false);
  });
});

describe('preparo do texto para a busca por palavras', () => {
  it('tira acento, caixa e pontuação', () => {
    expect(normalizeText('Retenção: 5 ANOS!')).toBe('retencao 5 anos');
  });

  it('descarta palavras vazias e repetidas', () => {
    expect(queryTerms('Qual é o prazo do prazo de retenção?')).toEqual(['prazo', 'retencao']);
  });

  it('não deixa passar operador do tsquery', () => {
    expect(toOrTsQuery(queryTerms("prazo & !retenção | 'x':*"))).toBe('prazo | retencao');
  });
});

describe('métricas dos evals', () => {
  it('Hit@k e MRR a partir das posições', () => {
    // 1º lugar, 3º lugar, 6º lugar e não encontrado.
    expect(stageMetrics([1, 3, 6, null])).toEqual({ hitAt1: 0.25, hitAt3: 0.5, hitAt5: 0.5, mrr: 0.375 });
  });

  it('a posição é a do primeiro trecho que contém a evidência, sem depender de acento', () => {
    expect(firstMatch(['férias', 'RETENÇÃO de 5 anos'], (t) => t, normalizeText('retenção de 5 anos'))).toBe(2);
    expect(firstMatch(['férias'], (t) => t, 'retencao')).toBeNull();
  });

  it('fidelidade é a média das respostas verificadas; erro não entra na conta', () => {
    const answer = (changes: Partial<CaseAnswer>): CaseAnswer => ({
      verdict: 'passed',
      claims: 4,
      supported: 4,
      faithfulness: 1,
      citationsOk: true,
      answerMs: 100,
      verificationMs: 50,
      ...changes,
    });
    const metrics = answerMetrics([
      answer({}),
      answer({ verdict: 'blocked-output', supported: 2, faithfulness: 0.5 }),
      answer({ verdict: 'error', faithfulness: null }),
    ]);
    expect(metrics).toMatchObject({ evaluated: 2, faithfulness: 0.75, hallucinated: 1, blocked: 1, errors: 1 });
  });
});

describe('custo das chamadas', () => {
  it('cobra entrada e saída pelo preço de cada modelo', () => {
    const million = { inputTokens: 1_000_000, outputTokens: 1_000_000 };
    expect(claudeCost('claude-opus-5-5', million)).toBeCloseTo(24);
    expect(claudeCost('claude-haiku-5-5', million)).toBeCloseTo(0.6);
    expect(embedCost('embed-v4.0', 1_000_000)).toBeCloseTo(0.12);
    expect(rerankCost('rerank-v3.5', 1000)).toBeCloseTo(2);
  });

  it('modelo sem preço cadastrado usa o do Opus, para não subestimar', () => {
    const usage = { inputTokens: 1000, outputTokens: 1000 };
    expect(claudeCost('modelo-novo', usage)).toBe(claudeCost('claude-opus-5-5', usage));
  });
});

describe('cache: a mesma pergunta', () => {
  it('ignora caixa, espaços e pontuação final', () => {
    expect(questionKey('  Qual o  PRAZO?? ')).toBe(questionKey('qual o prazo'));
  });

  it('um número diferente é outra pergunta', () => {
    expect(questionKey('limite de 50 mil')).not.toBe(questionKey('limite de 500 mil'));
  });
});

describe('limite de requisições por IP', () => {
  const call = (limit: ReturnType<typeof rateLimit>, ip: string) => {
    const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();
    limit({ ip } as Request, res as unknown as Response, next);
    return next.mock.calls.length ? 'passou' : res.status.mock.calls[0][0];
  };

  it('barra depois do máximo, por IP, e libera na janela seguinte', () => {
    vi.useFakeTimers();
    const limit = rateLimit({ windowMs: 1000, max: 2 });
    expect([call(limit, 'a'), call(limit, 'a'), call(limit, 'a')]).toEqual(['passou', 'passou', 429]);
    expect(call(limit, 'b')).toBe('passou');
    vi.advanceTimersByTime(1001);
    expect(call(limit, 'a')).toBe('passou');
    vi.useRealTimers();
  });
});

describe('proteção do banco de produção', () => {
  it('os testes se recusam a usar um banco que não seja local', () => {
    expect(() => assertLocalDatabase('postgres://u:p@servidor.postgres.database.azure.com:5432/db')).toThrow('Recusado');
    expect(assertLocalDatabase('postgres://u:p@localhost:5432/db')).toContain('localhost');
  });
});
