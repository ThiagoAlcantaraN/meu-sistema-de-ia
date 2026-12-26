/** Tabelas em Markdown: achar no texto e escrever cada linha com o nome das colunas. */
export interface MarkdownTable {
  columns: string[];
  rows: string[][];
}

export type MarkdownBlock = { kind: 'text'; text: string; start: number } | { kind: 'table'; table: MarkdownTable; start: number; end: number };

const isRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isDivider = (line: string) => /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(line);
const cellsOf = (line: string) => line.trim().slice(1, -1).split('|').map((cell) => cell.trim());

/** Separa o texto corrido das tabelas, na ordem em que aparecem. */
export function splitTables(markdown: string): MarkdownBlock[] {
  const lines = markdown.split('\n');
  const blocks: MarkdownBlock[] = [];
  let position = 0;
  let text = '';
  let textStart = 0;
  const flush = () => {
    if (text.trim()) blocks.push({ kind: 'text', text, start: textStart });
    text = '';
  };
  for (let i = 0; i < lines.length; ) {
    if (isRow(lines[i]) && isDivider(lines[i + 1] ?? '')) {
      flush();
      const start = position;
      let last = i + 2;
      while (last < lines.length && isRow(lines[last])) last++;
      position += lines.slice(i, last).reduce((sum, line) => sum + line.length + 1, 0);
      blocks.push({
        kind: 'table',
        table: { columns: cellsOf(lines[i]), rows: lines.slice(i + 2, last).map(cellsOf) },
        start,
        end: Math.min(position, markdown.length),
      });
      i = last;
      continue;
    }
    if (!text) textStart = position;
    text += `${lines[i]}\n`;
    position += lines[i].length + 1;
    i++;
  }
  flush();
  return blocks;
}

/** "Modalidade: Regra 2; Taxa base: 1,79% a.m.": a linha se explica sozinha, sem o cabeçalho por perto. */
export const rowSentence = (columns: string[], row: string[]) =>
  columns
    .flatMap((column, i) => (row[i] ? [column ? `${column}: ${row[i]}` : row[i]] : []))
    .join('; ');

/** Cada linha da tabela como um objeto de coluna e valor. */
export const rowObjects = ({ columns, rows }: MarkdownTable) =>
  rows.map((row) => Object.fromEntries(columns.map((column, i) => [column || `coluna ${i + 1}`, row[i] ?? ''])));
