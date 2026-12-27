/**
 * Regras do arquivo de exemplos (.jsonl): leitura, validação e contradições.
 * A tela e o servidor usam as mesmas funções, então o que a tela aceita é o que
 * o servidor aceita.
 */
import { PII_RULES } from '../../../shared/guardrails/definitions';

export const MAX_LINES = 50;
export const MAX_BYTES = 200 * 1024;
/** Linhas de teste usadas por rodada: cada uma são duas chamadas ao modelo. */
export const MAX_TEST_ROWS = 5;

export const TEXT_FIELDS = ['categoria', 'estado', 'tipo_clausula', 'acao_para_empresa'] as const;
export const NUMBER_FIELDS = ['valor_anterior', 'valor_novo'] as const;
export const FIELDS = ['categoria', 'estado', 'tipo_clausula', 'valor_anterior', 'valor_novo', 'acao_para_empresa'] as const;
export type Field = (typeof FIELDS)[number];

export interface ClauseOutput {
  categoria: string;
  estado: string;
  tipo_clausula: string;
  valor_anterior: number | null;
  valor_novo: number | null;
  acao_para_empresa: string;
}

export interface ExampleRow {
  id: string;
  grupo: 'treino' | 'teste';
  especialista: string;
  entrada: string;
  saida: ClauseOutput;
}

export interface Problem {
  /** Linha do arquivo, contando do 1. null quando o problema é do arquivo todo. */
  line: number | null;
  message: string;
}

export interface Dataset {
  rows: ExampleRow[];
  /** Enquanto houver um, não dá para rodar. */
  problems: Problem[];
  /** Quantos CPFs foram trocados por [CPF]. */
  maskedCpfs: number;
}

export interface Contradiction {
  /** A entrada normalizada: identifica o grupo de linhas. */
  key: string;
  entrada: string;
  rows: ExampleRow[];
}

const CPF = PII_RULES.find((rule) => rule.label === 'CPF')!;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A mesma cláusula com outro espaçamento ou outra caixa continua sendo a mesma. */
export const inputKey = (entrada: string) => entrada.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

const outputKey = (saida: ClauseOutput) => JSON.stringify(FIELDS.map((field) => saida[field]));

/** O que falta ou está errado na saída. Vazio quando ela serve. */
export function outputProblems(saida: unknown): string[] {
  if (!isRecord(saida)) return ['"saida" precisa ser um objeto com os seis campos'];
  const found: string[] = [];
  for (const field of FIELDS) {
    const value = saida[field];
    if (!(field in saida)) found.push(`falta "saida.${field}"`);
    else if ((NUMBER_FIELDS as readonly string[]).includes(field)) {
      if (value !== null && typeof value !== 'number') found.push(`"saida.${field}" precisa ser número ou null`);
    } else if (typeof value !== 'string' || !value.trim()) found.push(`"saida.${field}" precisa ser um texto preenchido`);
  }
  for (const name of Object.keys(saida)) {
    if (!(FIELDS as readonly string[]).includes(name)) found.push('"saida" tem um campo que não faz parte do formato');
  }
  return found;
}

function rowProblems(row: Record<string, unknown>): string[] {
  const found: string[] = [];
  for (const field of ['id', 'especialista', 'entrada'] as const) {
    if (!(field in row)) found.push(`falta "${field}"`);
    else if (typeof row[field] !== 'string' || !(row[field] as string).trim()) found.push(`"${field}" precisa ser um texto preenchido`);
  }
  if (!('grupo' in row)) found.push('falta "grupo"');
  else if (row.grupo !== 'treino' && row.grupo !== 'teste') found.push('"grupo" precisa ser "treino" ou "teste"');
  if (!('saida' in row)) found.push('falta "saida"');
  else found.push(...outputProblems(row.saida));
  return found;
}

export function parseDataset(text: string): Dataset {
  if (new TextEncoder().encode(text).length > MAX_BYTES) {
    return { rows: [], problems: [{ line: null, message: 'O arquivo passa de 200 KB.' }], maskedCpfs: 0 };
  }
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((content, i) => ({ content, line: i + 1 }))
    .filter(({ content }) => content.trim());
  if (!lines.length) return { rows: [], problems: [{ line: null, message: 'O arquivo está vazio.' }], maskedCpfs: 0 };
  if (lines.length > MAX_LINES) {
    return { rows: [], problems: [{ line: null, message: `O arquivo tem ${lines.length} linhas. O limite é ${MAX_LINES}.` }], maskedCpfs: 0 };
  }

  let maskedCpfs = 0;
  const mask = (value: string) =>
    value.replace(CPF.pattern, () => {
      maskedCpfs += 1;
      return CPF.mask;
    });

  const rows: ExampleRow[] = [];
  const problems: Problem[] = [];
  const idLine = new Map<string, number>();
  const seen: { line: number; row: ExampleRow }[] = [];

  for (const { content, line } of lines) {
    let raw: unknown;
    try {
      raw = JSON.parse(content);
    } catch {
      problems.push({ line, message: 'Não é um JSON válido.' });
      continue;
    }
    if (!isRecord(raw)) {
      problems.push({ line, message: 'A linha precisa ser um objeto JSON.' });
      continue;
    }
    const wrong = rowProblems(raw);
    if (wrong.length) {
      problems.push({ line, message: `${wrong.join('; ')}.` });
      continue;
    }
    const source = raw as unknown as ExampleRow;
    const row: ExampleRow = {
      id: mask(source.id.trim()),
      grupo: source.grupo,
      especialista: mask(source.especialista.trim()),
      entrada: mask(source.entrada.trim()),
      saida: {
        categoria: mask(source.saida.categoria.trim()),
        estado: mask(source.saida.estado.trim()),
        tipo_clausula: mask(source.saida.tipo_clausula.trim()),
        valor_anterior: source.saida.valor_anterior,
        valor_novo: source.saida.valor_novo,
        acao_para_empresa: mask(source.saida.acao_para_empresa.trim()),
      },
    };
    const sameId = idLine.get(row.id);
    if (sameId) problems.push({ line, message: `O id "${row.id}" já foi usado na linha ${sameId}.` });
    else idLine.set(row.id, line);

    const sameInput = seen.filter((other) => inputKey(other.row.entrada) === inputKey(row.entrada));
    const leaked = sameInput.find((other) => other.row.grupo !== row.grupo);
    const repeated = sameInput.find((other) => other.row.grupo === row.grupo && outputKey(other.row.saida) === outputKey(row.saida));
    if (leaked) problems.push({ line, message: `A mesma cláusula está em treino e em teste (linha ${leaked.line}): o modelo já veria a resposta.` });
    if (repeated) problems.push({ line, message: `Repete a cláusula e a saída da linha ${repeated.line}.` });
    seen.push({ line, row });
    rows.push(row);
  }

  if (!problems.length) {
    if (!rows.some((row) => row.grupo === 'treino')) problems.push({ line: null, message: 'Falta pelo menos uma linha de treino.' });
    if (!rows.some((row) => row.grupo === 'teste')) problems.push({ line: null, message: 'Falta pelo menos uma linha de teste.' });
  }
  return { rows, problems, maskedCpfs };
}

/** Linhas do mesmo grupo com a mesma cláusula e saídas diferentes. */
export function findContradictions(rows: ExampleRow[]): Contradiction[] {
  const groups = new Map<string, ExampleRow[]>();
  for (const row of rows) {
    const key = `${row.grupo}:${inputKey(row.entrada)}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups]
    .filter(([, group]) => new Set(group.map((row) => outputKey(row.saida))).size > 1)
    .map(([key, group]) => ({ key, entrada: group[0].entrada, rows: group }));
}

/** Em quais campos as saídas de uma contradição discordam. */
export const conflictingFields = (rows: ExampleRow[]): Field[] =>
  FIELDS.filter((field) => new Set(rows.map((row) => JSON.stringify(row.saida[field]))).size > 1);

/** Troca as linhas em conflito por uma só, a escolhida, no lugar da primeira. */
export function resolveContradiction(rows: ExampleRow[], conflict: Contradiction, chosen: ExampleRow): ExampleRow[] {
  const ids = new Set(conflict.rows.map((row) => row.id));
  const first = rows.findIndex((row) => ids.has(row.id));
  return rows.flatMap((row, i) => (i === first ? [chosen] : ids.has(row.id) ? [] : [row]));
}

export const toJsonl = (rows: ExampleRow[]) => rows.map((row) => JSON.stringify(row)).join('\n');

export const trainRows = (rows: ExampleRow[]) => rows.filter((row) => row.grupo === 'treino');
export const testRows = (rows: ExampleRow[]) => rows.filter((row) => row.grupo === 'teste').slice(0, MAX_TEST_ROWS);

/** O arquivo do botão "Baixar modelo": uma linha de cada grupo, para preencher por cima. */
export const TEMPLATE_JSONL = toJsonl([
  {
    id: 'ex-01',
    grupo: 'treino',
    especialista: 'A',
    entrada: 'Em São Paulo, o piso salarial passa de R$ 1.800,00 para R$ 1.900,00.',
    saida: { categoria: 'piso_salarial', estado: 'SP', tipo_clausula: 'reajuste', valor_anterior: 1800, valor_novo: 1900, acao_para_empresa: 'ATUALIZAR_PISO_NA_FOLHA' },
  },
  {
    id: 'te-01',
    grupo: 'teste',
    especialista: 'A',
    entrada: 'No Paraná, o piso salarial passa de R$ 1.700,00 para R$ 1.790,00.',
    saida: { categoria: 'piso_salarial', estado: 'PR', tipo_clausula: 'reajuste', valor_anterior: 1700, valor_novo: 1790, acao_para_empresa: 'ATUALIZAR_PISO_NA_FOLHA' },
  },
]);
