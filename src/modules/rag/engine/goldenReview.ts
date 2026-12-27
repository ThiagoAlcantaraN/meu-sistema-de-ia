/** Contas da tela de gabarito: quem acertou, o que mudou entre rodadas e se o juiz concorda com a pessoa. */
import type { EvalCaseResult } from '../api/ragApi';

/** A nota que vale: a da pessoa, quando ela olhou; senão, a do juiz. null = ninguém decidiu. */
export const isRight = (r: EvalCaseResult | undefined): boolean | null => {
  const g = r?.answer?.graded;
  return g ? (g.human ?? g.judge.correct) : null;
};

export interface GoldenScore {
  right: number;
  /** Perguntas com nota, do juiz ou da pessoa. */
  total: number;
  /** Quantas a pessoa conferiu, e em quantas o juiz tinha dado a mesma nota. */
  reviewed: number;
  agreed: number;
  /** Aprovadas pela fidelidade, mas erradas pelo gabarito. */
  faithfulButWrong: number;
  /** Certas pelo gabarito, mas que os guardrails não deixaram chegar ao cliente. */
  rightButBlocked: number;
}

export function goldenScore(results: EvalCaseResult[]): GoldenScore {
  const graded = results.filter((r) => isRight(r) !== null);
  const reviewed = results.filter((r) => typeof r.answer?.graded?.human === 'boolean');
  return {
    right: graded.filter((r) => isRight(r)).length,
    total: graded.length,
    reviewed: reviewed.length,
    agreed: reviewed.filter((r) => r.answer!.graded!.human === r.answer!.graded!.judge.correct).length,
    faithfulButWrong: graded.filter((r) => !isRight(r) && r.answer!.verdict === 'passed' && r.answer!.faithfulness === 1).length,
    rightButBlocked: graded.filter((r) => isRight(r) && r.answer!.verdict === 'blocked-output').length,
  };
}

export type Change = 'piorou' | 'melhorou' | null;

/** O que aconteceu com a resposta desta pergunta em relação à rodada anterior. */
export function changeOf(now: EvalCaseResult, before: EvalCaseResult | undefined): Change {
  const [a, b] = [isRight(before), isRight(now)];
  if (a === null || b === null || a === b) return null;
  return b ? 'melhorou' : 'piorou';
}
