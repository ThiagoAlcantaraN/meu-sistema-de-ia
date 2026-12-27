/** Compara a resposta do modelo com a saída esperada, campo por campo. Nenhum modelo dá nota aqui. */
import { FIELDS, outputProblems, type ClauseOutput, type ExampleRow, type Field } from './dataset';

export interface Answer {
  text: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  ms: number;
}

export interface Score {
  /** A resposta inteira é um JSON com os seis campos, sem nada em volta. */
  validJson: boolean;
  /** Valor recebido em cada campo; undefined quando o campo não veio. */
  values: Partial<Record<Field, unknown>>;
  correct: Record<Field, boolean>;
}

export interface RoundCase {
  test: ExampleRow;
  before: Answer;
  after: Answer;
}

/** Uma rodada como o servidor devolve e como fica salva no arquivo da demonstração. */
export interface Round {
  ranAt: string;
  model: string;
  trainCount: number;
  cases: RoundCase[];
}

const parse = (text: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const sameValue = (expected: string | number | null, received: unknown) =>
  typeof expected === 'string' && typeof received === 'string'
    ? expected.trim().toLowerCase() === received.trim().toLowerCase()
    : expected === received;

export function scoreAnswer(text: string, expected: ClauseOutput): Score {
  const whole = parse(text.trim());
  // Com texto ou bloco de código em volta o JSON é inválido, mas os campos ainda são conferidos:
  // assim o erro de formato não derruba também a nota do conteúdo.
  const found = whole ?? parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) ?? {};
  const values: Score['values'] = {};
  for (const field of FIELDS) if (Object.hasOwn(found, field)) values[field] = found[field];
  return {
    validJson: whole !== null && outputProblems(whole).length === 0,
    values,
    correct: Object.fromEntries(FIELDS.map((field) => [field, field in values && sameValue(expected[field], values[field])])) as Record<Field, boolean>,
  };
}

export interface Summary {
  correctFields: number;
  totalFields: number;
  /** Sem o código da ação, que só os exemplos ensinam: mostra quanto do ganho vem dos outros campos. */
  correctWithoutAction: number;
  totalWithoutAction: number;
  validJson: number;
  answers: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Tempo médio de uma resposta. */
  averageMs: number;
}

export function summarize(cases: RoundCase[], side: 'before' | 'after'): Summary {
  const scores = cases.map((item) => scoreAnswer(item[side].text, item.test.saida));
  const sum = (pick: (answer: Answer) => number) => cases.reduce((total, item) => total + pick(item[side]), 0);
  return {
    correctFields: scores.reduce((total, score) => total + FIELDS.filter((field) => score.correct[field]).length, 0),
    totalFields: cases.length * FIELDS.length,
    correctWithoutAction: scores.reduce((total, score) => total + FIELDS.filter((field) => field !== 'acao_para_empresa' && score.correct[field]).length, 0),
    totalWithoutAction: cases.length * (FIELDS.length - 1),
    validJson: scores.filter((score) => score.validJson).length,
    answers: cases.length,
    inputTokens: sum((a) => a.inputTokens),
    outputTokens: sum((a) => a.outputTokens),
    costUsd: sum((a) => a.costUsd),
    averageMs: cases.length ? sum((a) => a.ms) / cases.length : 0,
  };
}

export const percent = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);
