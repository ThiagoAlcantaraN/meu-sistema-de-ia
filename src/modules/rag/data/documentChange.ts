import type { GoldenVersion } from './goldenAnswers';

/*
 * O que a v02 da política de crédito mudou em cada etapa. Os trechos e as respostas são de uma execução real em
 * 27/12/2026, num banco separado do site, com a pergunta do Entendimento ("E se eu der meu carro em garantia?").
 */

export const CHANGE_DATE = '27/12/2026';

/** As regras que mais mudaram, copiadas dos dois documentos. */
export const RULE_CHANGES: { rule: string; v01: string; v02: string }[] = [
  { rule: 'Taxa com um bem em garantia (score 720)', v01: '1,79% ao mês', v02: '1,65% ao mês' },
  { rule: 'Taxa sem garantia (score 720)', v01: '2,89% ao mês', v02: '3,15% ao mês' },
  { rule: 'Prazo com dois bens em garantia', v01: 'até 120 meses', v02: 'até 144 meses' },
  { rule: 'Quanto do valor do bem posso financiar', v01: 'até 70%', v02: 'até 65%' },
  { rule: 'Sem garantia com score de 500 a 599', v01: 'permitido, até R$ 15.000', v02: 'vedado' },
  { rule: 'Desconto pelo CEP', v01: '0,15 ponto: SP, MG, PR e SC', v02: '0,20 ponto: SP, RJ, RS e PR' },
  { rule: 'Idade do carro em garantia', v01: 'o documento não fala', v02: 'no máximo 10 anos' },
  { rule: 'Bônus de relacionamento e taxa mínima', v01: 'não existiam', v02: '0,10 ponto a menos e piso de 0,99% ao mês' },
];

export const CHUNK_CHANGES: { section: string; v01: number; v02: number }[] = [
  { section: 'Título e objetivo', v01: 2, v02: 2 },
  { section: 'Matriz de taxas por score', v01: 23, v02: 23 },
  { section: 'Regras 1, 2 e 3', v01: 3, v02: 3 },
  { section: 'Regra 4, sobre veículos (nova)', v01: 0, v02: 1 },
  { section: 'Bens aceitos e documentos', v01: 4, v02: 3 },
  { section: 'Descontos e taxa mínima', v01: 2, v02: 3 },
];

interface TopChunk {
  version: GoldenVersion;
  heading: string;
  score: number;
}

export interface Scenario {
  label: string;
  candidates: Record<GoldenVersion, number>;
  /** Os 4 trechos que foram para o prompt. */
  top: TopChunk[];
  /** O começo da resposta sobre a taxa com o carro em garantia, como o agente escreveu. */
  answer: string;
  note?: string;
}

export const SCENARIOS: Scenario[] = [
  {
    label: 'Só a v01',
    candidates: { v01: 25, v02: 0 },
    top: [
      { version: 'v01', heading: 'Regra 2: um bem em garantia', score: 0.55 },
      { version: 'v01', heading: 'Matriz, score 700 a 799: vários bens', score: 0.44 },
      { version: 'v01', heading: 'Matriz, score 700 a 799: um bem', score: 0.43 },
      { version: 'v01', heading: 'Matriz, score 700 a 799: sem garantia', score: 0.43 },
    ],
    answer: 'Com score 720 (risco R3) e o carro como garantia, a taxa base é de 1,79% ao mês.',
    note: 'Esta resposta é de outra execução do mesmo dia. Na simulação, a conferência de fidelidade barrou o texto por uma afirmação sem apoio.',
  },
  {
    label: 'v01 e v02 juntas',
    candidates: { v01: 23, v02: 14 },
    top: [
      { version: 'v01', heading: 'Regra 2: um bem em garantia', score: 0.67 },
      { version: 'v02', heading: 'Regra 1: sem garantia', score: 0.59 },
      { version: 'v02', heading: 'Regra 2: um bem em garantia', score: 0.56 },
      { version: 'v01', heading: 'Matriz, score 700 a 799: vários bens', score: 0.56 },
    ],
    answer: 'A taxa base para R3 é de 1,65% ao mês. Ela foi atualizada e antes era de 1,79% ao mês.',
  },
  {
    label: 'Só a v02',
    candidates: { v01: 0, v02: 24 },
    top: [
      { version: 'v02', heading: 'Regra 1: sem garantia', score: 0.59 },
      { version: 'v02', heading: 'Regra 2: um bem em garantia', score: 0.56 },
      { version: 'v02', heading: 'Regra 3: vários bens', score: 0.55 },
      { version: 'v02', heading: 'Matriz, score 700 a 799: sem garantia', score: 0.54 },
    ],
    answer: 'Taxa com garantia de 1 bem (risco R3): 1,65% ao mês.',
  },
];
