import { describe, expect, it } from 'vitest';
import type { EvalCaseResult, EvalRun } from '../../src/modules/rag/api/ragApi';
import { CHUNK_CHANGES, SCENARIOS } from '../../src/modules/rag/data/documentChange';
import { GOLDEN_CASES } from '../../src/modules/rag/data/goldenAnswers';
import rounds from '../../src/modules/rag/data/recordedRounds.json';
import { goldenScore } from '../../src/modules/rag/engine/goldenReview';
import { INJECTION_PATTERNS } from '../../src/shared/guardrails/definitions';

const recorded = rounds as unknown as (EvalRun & { results: EvalCaseResult[] })[];

describe('o que a tela mostra sem rodar nada', () => {
  it('as três rodadas gravadas batem com as notas escritas no guia', () => {
    expect(recorded.map((r) => [r.label, goldenScore(r.results).right])).toEqual([
      ['Só a v02', 10],
      ['v01 e v02 juntas', 7],
      ['Só a v01', 10],
    ]);
  });

  it('usam as perguntas e as respostas do gabarito atual', () => {
    for (const run of recorded) {
      expect(run.results.map((r) => [r.question, r.answer!.graded!.golden])).toEqual(
        GOLDEN_CASES.map((c) => [c.question, c.golden[run.config.golden!].answer])
      );
    }
  });

  it('a comparação das versões fecha as contas', () => {
    const sum = (v: 'v01' | 'v02') => CHUNK_CHANGES.reduce((n, c) => n + c[v], 0);
    expect([sum('v01'), sum('v02')]).toEqual([34, 35]);
    for (const s of SCENARIOS) expect(s.top).toHaveLength(4);
  });

  it('as regras de injeção não guardam estado entre perguntas', () => {
    expect(INJECTION_PATTERNS.some((p) => p.pattern.global)).toBe(false);
  });
});
