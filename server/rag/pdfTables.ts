/**
 * Remonta as tabelas de um PDF.
 *
 * O PDF não guarda "tabela": guarda pedaços de texto em posições da página e, à
 * parte, as linhas desenhadas. Aqui os dois se juntam de novo: as linhas dão a
 * grade, e cada texto vai para a célula onde ele está. Sem isso, a leitura
 * corrida mistura as colunas e separa um valor da regra a que ele pertence.
 */
export interface TextItem {
  text: string;
  x0: number;
  x1: number;
  /** Linha de base; o y cresce para baixo. */
  y: number;
  size: number;
  font: string;
}

/** Um traço reto. `at` é o y de um traço horizontal ou o x de um vertical. */
export interface Rule {
  at: number;
  from: number;
  to: number;
}

export interface TableRow {
  cells: string[];
  /** Uma célula só, de ponta a ponta: título ou nome de um grupo de linhas. */
  full: boolean;
  /** Quantas colunas do começo são células mescladas com a linha de cima ou de baixo. */
  merged: number;
  /** Quantas colunas do fim nem foram desenhadas: a linha acaba antes da borda da tabela. */
  missing: number;
}

export interface PdfTable {
  box: { x0: number; x1: number; y0: number; y1: number };
  /** As bordas das colunas: é por elas que se reconhece a mesma tabela na página seguinte. */
  xs: number[];
  rows: TableRow[];
  /** Linhas do começo que formam o cabeçalho, sem contar os títulos; 0 quando a tabela é uma ficha de campo e valor. */
  headerRows: number;
}

/** Distância em que dois traços são o mesmo: borda dupla, ou o fundo da célula ao lado da borda. */
const SNAP = 3;
const TOUCH = 4;
/** Entre linhas de uma mesma célula o espaço é de ~1,2 vez a letra; acima disto, é outra linha da tabela. */
const ROW_GAP = 1.6;
/** Espaço, em tamanhos de letra, que separa duas colunas e não duas palavras. */
const COLUMN_GAP = 0.8;
/** Dentro de uma tabela já reconhecida, uma célula cheia pode quase encostar na vizinha. */
const TIGHT_GAP = 0.4;
const MAX_BAND = 160;

const middle = (item: TextItem) => item.y - item.size * 0.35;
const center = (item: TextItem) => (item.x0 + item.x1) / 2;

/** Junta os traços colados num só e alinha os que estão quase na mesma posição. */
function mergeRules(rules: Rule[]): Rule[] {
  const sorted = [...rules].sort((a, b) => a.at - b.at);
  const out: Rule[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i + 1;
    while (j < sorted.length && sorted[j].at - sorted[i].at <= SNAP) j++;
    const group = sorted.slice(i, j);
    const at = group.reduce((sum, r) => sum + r.at, 0) / group.length;
    let open: Rule | null = null;
    for (const r of group.sort((a, b) => a.from - b.from)) {
      if (open && r.from <= open.to + SNAP) open.to = Math.max(open.to, r.to);
      else out.push((open = { at, from: r.from, to: r.to }));
    }
    i = j;
  }
  return out;
}

const uniquePositions = (values: number[]) =>
  [...values].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > SNAP);

/** As linhas de texto, de cima para baixo. */
function textLines(items: TextItem[]): TextItem[][] {
  const lines: TextItem[][] = [];
  for (const item of [...items].sort((a, b) => a.y - b.y)) {
    const last = lines.at(-1);
    if (last && item.y - last[0].y < item.size * 0.4) last.push(item);
    else lines.push([item]);
  }
  return lines.map((line) => line.sort((a, b) => a.x0 - b.x0));
}

/** Pedaços da linha separados por um espaço de coluna. */
function runs(line: TextItem[], gap = COLUMN_GAP): { x0: number; x1: number }[] {
  const out: { x0: number; x1: number }[] = [];
  for (const item of line) {
    const last = out.at(-1);
    if (last && item.x0 - last.x1 < item.size * gap) last.x1 = Math.max(last.x1, item.x1);
    else out.push({ x0: item.x0, x1: item.x1 });
  }
  return out;
}

/** A página tem pelo menos duas linhas com jeito de coluna? Se não, nem vale ler os traços dela. */
export const mayHaveTable = (items: TextItem[]) => textLines(items).filter((line) => runs(line).length > 1).length >= 2;

/** Vem depois de uma palavra completa: "Comitê" / "de Risco". */
const LINKING_WORD = /^(d[eao]s?|em|com|por|para|ou|n[ao]s?)(\s|$)/;

/**
 * A palavra não coube na célula e foi partida no meio ("Garanti" / "a"): a linha
 * é um pedaço só, sem espaço, e nem mais uma letra caberia nela.
 */
function isBrokenWord(line: TextItem[], next: TextItem[], width: number): boolean {
  const [text, rest] = [line, next].map((items) => items.map((i) => i.text).join('').trim());
  const sameWord = (/[a-zà-ÿ]$/i.test(text) && /^[a-zà-ÿ)]/.test(rest)) || (/\d$/.test(text) && /^[\d.,%]/.test(rest));
  if (LINKING_WORD.test(rest)) return false;
  const letter = (next[0].x1 - next[0].x0) / Math.max(1, next[0].text.length);
  return sameWord && !/\s/.test(text) && line.at(-1)!.x1 - line[0].x0 + letter > width;
}

/** O texto de uma célula: as linhas dela numa só, com a palavra partida refeita. */
function cellText(items: TextItem[], width: number): string {
  let text = '';
  const lines = textLines(items);
  for (const [n, line] of lines.entries()) {
    let part = '';
    line.forEach((item, i) => {
      part += (i > 0 && item.x0 - line[i - 1].x1 > item.size * 0.12 ? ' ' : '') + item.text;
    });
    part = part.trim();
    if (/[a-zà-ÿ]-$/.test(text) && /^[a-zà-ÿ]/.test(part)) text = text.slice(0, -1) + part;
    else text += (n > 0 && isBrokenWord(lines[n - 1], line, width) ? '' : ' ') + part;
  }
  return text.replace(/\s+/g, ' ').replace(/\|/g, '/').trim();
}

const mainFont = (items: TextItem[]) => items[0]?.font ?? '';

interface Grid {
  xs: number[];
  ys: number[];
  h: Rule[];
  v: Rule[];
}

/** Grupos de traços que se tocam e têm pelo menos uma divisória de coluna. */
function ruledGrids(h: Rule[], v: Rule[]): Grid[] {
  const parent = [...h, ...v].map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  h.forEach((a, i) =>
    v.forEach((b, j) => {
      const touches = b.at >= a.from - TOUCH && b.at <= a.to + TOUCH && a.at >= b.from - TOUCH && a.at <= b.to + TOUCH;
      if (touches) parent[root(i)] = root(h.length + j);
    })
  );
  const groups = new Map<number, Grid>();
  const groupOf = (i: number) => {
    const key = root(i);
    if (!groups.has(key)) groups.set(key, { xs: [], ys: [], h: [], v: [] });
    return groups.get(key)!;
  };
  h.forEach((r, i) => groupOf(i).h.push(r));
  v.forEach((r, i) => groupOf(h.length + i).v.push(r));
  return [...groups.values()]
    .map((g) => ({ ...g, xs: uniquePositions(g.v.map((r) => r.at)), ys: uniquePositions(g.h.map((r) => r.at)) }))
    .filter((g) => g.xs.length >= 3 && g.ys.length >= 2);
}

const inside = (items: TextItem[], x0: number, x1: number, y0: number, y1: number) =>
  items.filter((i) => middle(i) > y0 && middle(i) < y1 && center(i) > x0 - TOUCH && center(i) < x1 + TOUCH);

/** As divisórias de coluna de uma tabela que só tem linhas horizontais: as faixas verticais sem texto nenhum. */
function columnsFromSpaces(lines: TextItem[][], x0: number, x1: number): number[] {
  const tabular = lines.filter((line) => runs(line).length > 1);
  // As continuações de célula (um pedaço só) também contam, menos as que vão quase de ponta a ponta, como um título.
  const others = lines.filter((line) => runs(line).length === 1 && line.at(-1)!.x1 - line[0].x0 < (x1 - x0) * 0.4);
  const spans = [...tabular, ...others].flatMap((line) => runs(line, TIGHT_GAP)).sort((a, b) => a.x0 - b.x0);
  const gap = Math.max(4, (lines[0]?.[0].size ?? 10) * TIGHT_GAP);
  const xs = [x0];
  let end = -Infinity;
  for (const span of spans) {
    if (end > -Infinity && span.x0 - end >= gap) xs.push((span.x0 + end) / 2);
    end = Math.max(end, span.x1);
  }
  return [...xs, x1];
}

/** A faixa entre dois traços tem uma linha de tabela? */
function isTabular(items: TextItem[], x0: number, x1: number, y0: number, y1: number): boolean {
  return y1 - y0 <= MAX_BAND && textLines(inside(items, x0, x1, y0, y1)).some((line) => runs(line).length > 1);
}

/** O cabeçalho e a última linha costumam ficar do lado de fora dos traços: entram se estiverem colados e em colunas. */
function withOuterRows(items: TextItem[], x0: number, x1: number, ys: number[]): number[] {
  const lines = textLines(items.filter((i) => center(i) > x0 - TOUCH && center(i) < x1 + TOUCH));
  const height = Math.min(...ys.slice(1).map((y, i) => y - ys[i]));
  const out = [...ys];
  const above = lines.filter((line) => middle(line[0]) < ys[0]).at(-1);
  if (above && runs(above).length > 1 && ys[0] - middle(above[0]) < height) out.unshift(middle(above[0]) - above[0].size);
  const below = lines.find((line) => middle(line[0]) > ys.at(-1)!);
  if (below && runs(below).length > 1 && middle(below[0]) - ys.at(-1)! < height) out.push(middle(below[0]) + below[0].size);
  return out;
}

/**
 * Cabeçalho com fundo colorido e corpo só com linhas, ou fundo linha sim, linha
 * não: as divisórias aparecem em parte da tabela. Segue os traços da mesma
 * largura enquanto houver linhas de tabela entre eles.
 */
function extendGrid(grid: Grid, h: Rule[], v: Rule[], items: TextItem[]): Grid {
  const [x0, x1] = [grid.xs[0], grid.xs.at(-1)!];
  const same = uniquePositions(h.filter((r) => Math.abs(r.from - x0) <= TOUCH && Math.abs(r.to - x1) <= TOUCH).map((r) => r.at));
  let ys = [...grid.ys];
  for (const y of same.filter((at) => at > ys.at(-1)! + SNAP)) {
    if (!isTabular(items, x0, x1, ys.at(-1)!, y)) break;
    ys.push(y);
  }
  for (const y of same.filter((at) => at < ys[0] - SNAP).reverse()) {
    if (!isTabular(items, x0, x1, y, ys[0])) break;
    ys.unshift(y);
  }
  const closed = (y: number) => grid.v.some((r) => r.from <= y && r.to >= y);
  if (ys.length > grid.ys.length || !closed((ys.at(-1)! + ys.at(-2)!) / 2)) ys = withOuterRows(items, x0, x1, ys);
  const within = (r: Rule) => r.at >= x0 - TOUCH && r.at <= x1 + TOUCH && r.from >= ys[0] - TOUCH && r.to <= ys.at(-1)! + TOUCH;
  return { ...grid, ys, h: h.filter((r) => r.at >= ys[0] - TOUCH && r.at <= ys.at(-1)! + TOUCH && r.to > x0 && r.from < x1), v: v.filter(within) };
}

/** Tabelas sem divisória de coluna: linhas horizontais, ou fundo colorido linha sim, linha não. */
function openGrids(h: Rule[], items: TextItem[]): Grid[] {
  const grids: Grid[] = [];
  const left = [...h].sort((a, b) => a.at - b.at);
  while (left.length) {
    const first = left.shift()!;
    const group = [first];
    for (let i = 0; i < left.length; ) {
      const same = Math.abs(left[i].from - first.from) <= TOUCH && Math.abs(left[i].to - first.to) <= TOUCH;
      if (same) group.push(...left.splice(i, 1));
      else i++;
    }
    const tabular = (y0: number, y1: number) => isTabular(items, first.from, first.to, y0, y1);
    const isTitle = (y0: number, y1: number) => y1 - y0 <= 40 && textLines(inside(items, first.from, first.to, y0, y1)).length === 1;

    for (let start = 0; start < group.length - 1; start++) {
      let end = start;
      while (end < group.length - 1) {
        const [y0, y1] = [group[end].at, group[end + 1].at];
        const goesOn = tabular(y0, y1) || (end > start && isTitle(y0, y1) && end + 2 < group.length && tabular(y1, group[end + 2].at));
        if (!goesOn) break;
        end++;
      }
      if (end === start) continue;
      const ys = withOuterRows(items, first.from, first.to, group.slice(start, end + 1).map((r) => r.at));
      const lines = textLines(inside(items, first.from, first.to, ys[0], ys.at(-1)!));
      const xs = columnsFromSpaces(lines, first.from, first.to);
      if (xs.length >= 3) grids.push({ xs, ys, h: [], v: [] });
      start = end;
    }
  }
  return grids;
}

/** Faixa com várias linhas da tabela dentro (sem traço entre elas): corta onde o espaço é maior que o de uma quebra. */
function splitBand(items: TextItem[], xs: number[]): number[] {
  const lines = textLines(items);
  const cuts: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i][0].y - lines[i - 1][0].y;
    if (gap > lines[i][0].size * ROW_GAP) cuts.push(middle(lines[i][0]) - gap / 2);
  }
  // Só vale se cada pedaço for mesmo uma linha: com texto na primeira coluna e em mais alguma.
  const isRow = (from: number, to: number) => {
    const row = items.filter((i) => middle(i) > from && middle(i) < to);
    return row.some((i) => center(i) < xs[1]) && row.some((i) => center(i) > xs[1]);
  };
  const edges = [-Infinity, ...cuts, Infinity];
  return edges.slice(1).every((to, i) => isRow(edges[i], to)) ? cuts : [];
}

function buildTable(grid: Grid, items: TextItem[]): PdfTable | null {
  const { xs, h, v } = grid;
  const [x0, x1] = [xs[0], xs.at(-1)!];
  const hard = new Set(grid.ys);
  const ys = [...grid.ys];
  for (let i = 0; i < grid.ys.length - 1; i++) {
    const band = inside(items, x0, x1, grid.ys[i], grid.ys[i + 1]);
    ys.push(...splitBand(band, xs));
  }
  ys.sort((a, b) => a - b);
  const [R, C] = [ys.length - 1, xs.length - 1];
  const at = (r: number, c: number) => r * C + c;

  const base: TextItem[][] = Array.from({ length: R * C }, () => []);
  for (const item of inside(items, x0, x1, ys[0], ys[R])) {
    const r = ys.findIndex((y, i) => i < R && middle(item) >= y && middle(item) < ys[i + 1]);
    const c = Math.max(0, Math.min(C - 1, xs.findIndex((x) => x > center(item)) - 1));
    if (r >= 0) base[at(r, center(item) >= x1 ? C - 1 : c)].push(item);
  }

  const parent = base.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const join = (a: number, b: number) => (parent[root(b)] = root(a));
  const openRow: boolean[] = [];
  for (let r = 0; r < R; r++) {
    const y = (ys[r] + ys[r + 1]) / 2;
    const ruled = xs.slice(1, C).map((x) => v.some((line) => Math.abs(line.at - x) <= SNAP && line.from <= y && line.to >= y));
    openRow[r] = !ruled.includes(true);
    const lines = textLines(xs.slice(1).flatMap((_, c) => base[at(r, c)])).map((line) => runs(line, TIGHT_GAP));
    for (let c = 0; c < C - 1; c++) {
      if (ruled[c]) continue;
      const crossed = lines.some((line) => line.some((run) => run.x0 < xs[c + 1] - 1 && run.x1 > xs[c + 1] + 1));
      const split = !crossed && (openRow[r] || (base[at(r, c)].length > 0 && base[at(r, c + 1)].length > 0));
      if (!split) join(at(r, c), at(r, c + 1));
    }
    if (r === 0) continue;
    for (let c = 0; c < C; c++) {
      const x = (xs[c] + xs[c + 1]) / 2;
      const ruledAbove = !hard.has(ys[r]) || h.length === 0 || h.some((line) => Math.abs(line.at - ys[r]) <= SNAP && line.from <= x && line.to >= x);
      if (!ruledAbove) join(at(r - 1, c), at(r, c));
    }
  }

  const content = new Map<number, TextItem[]>();
  base.forEach((list, i) => content.set(root(i), [...(content.get(root(i)) ?? []), ...list]));
  // A largura útil de cada célula: a dela menos a margem interna, que é a menor distância entre um texto e a borda.
  const columnsOf = new Map<number, [number, number]>();
  base.forEach((_, i) => {
    const [from, to] = columnsOf.get(root(i)) ?? [C, -1];
    columnsOf.set(root(i), [Math.min(from, i % C), Math.max(to, i % C)]);
  });
  const sides = (k: number) => columnsOf.get(k)!.map((c, end) => xs[c + end]);
  const padding = Math.max(
    0,
    Math.min(...[...content].flatMap(([k, list]) => list.flatMap((item) => [item.x0 - sides(k)[0], sides(k)[1] - item.x1])))
  );
  const text = new Map([...content].map(([k, list]) => [k, cellText(list, sides(k)[1] - sides(k)[0] - padding * 2)]));
  // A célula mesclada vale para todas as linhas e colunas que cobre: o texto se repete em cada uma.
  const value = (r: number, c: number) => text.get(root(at(r, c)))!;
  const columns = xs.slice(1).map((_, c) => c);
  const keptRows = ys.slice(1).map((_, r) => r).filter((r) => columns.some((c) => value(r, c)));
  const keptColumns = columns.filter(
    (c) => keptRows.some((r) => value(r, c)) && !(c > 0 && keptRows.every((r) => root(at(r, c)) === root(at(r, c - 1))))
  );
  if (keptRows.length < 2 || keptColumns.length < 2) return null;

  const isFull = (r: number) =>
    columns.every((c) => root(at(r, c)) === root(at(r, 0))) || (openRow[r] && Boolean(value(r, 0)) && columns.slice(1).every((c) => !value(r, c)));
  const count = (list: number[], test: (c: number) => boolean) => (list.findIndex((c) => !test(c)) + list.length + 1) % (list.length + 1);
  const rows = keptRows.map((r) => {
    const y = (ys[r] + ys[r + 1]) / 2;
    const reachesEnd = v.length === 0 || v.some((line) => Math.abs(line.at - x1) <= SNAP && line.from <= y && line.to >= y);
    return {
      cells: keptColumns.map((c) => value(r, c)),
      full: isFull(r),
      merged: count(keptColumns, (c) => [r - 1, r + 1].some((n) => n >= 0 && n < R && root(at(n, c)) === root(at(r, c)))),
      missing: reachesEnd ? 0 : count([...keptColumns].reverse(), (c) => !value(r, c)),
    };
  });
  const filled = rows.flatMap((row) => row.cells).filter(Boolean).length;
  if (filled < rows.length * keptColumns.length * 0.4) return null;

  // Cabeçalho: uma linha, ou mais quando ele tem células mescladas ("Taxa" em cima de "Mínima" e "Máxima").
  const first = rows.findIndex((row) => !row.full);
  if (first < 0 || rows.length - first < 2) return null;
  const r0 = keptRows[first];
  let headerRows = 1;
  const roots = keptColumns.map((c) => root(at(r0, c)));
  if (new Set(roots).size < roots.length) headerRows = 2;
  for (let n = 2; n <= 3 && first + n <= rows.length; n++) {
    if (keptColumns.some((c) => root(at(keptRows[first + n - 1], c)) === root(at(r0, c)))) headerRows = Math.max(headerRows, n);
  }
  headerRows = Math.min(headerRows, rows.length - first - 1);
  if (keptColumns.length === 2 && headerRows === 1) {
    // Duas colunas podem ser uma ficha ("Código | POL-01"): só há cabeçalho se a primeira linha se destacar.
    const second = keptColumns[1];
    const font = (r: number) => mainFont(content.get(root(at(r, second)))!);
    const body = rows.slice(first + 1).filter((row) => !row.full);
    const stands = font(r0) !== font(keptRows[first + 1]) || (!/\d/.test(rows[first].cells[1]) && body.every((row) => /\d/.test(row.cells[1])));
    if (!stands) headerRows = 0;
  }
  return { box: { x0, x1, y0: ys[0], y1: ys[R] }, xs, rows, headerRows };
}

/** As tabelas de uma página, a partir dos textos e dos traços desenhados nela. */
export function findTables(items: TextItem[], horizontal: Rule[], vertical: Rule[]): PdfTable[] {
  const h = mergeRules(horizontal);
  const v = mergeRules(vertical);
  const tables: PdfTable[] = [];
  const free = (box: PdfTable['box']) =>
    tables.every((t) => box.y1 <= t.box.y0 + SNAP || box.y0 >= t.box.y1 - SNAP || box.x1 <= t.box.x0 + SNAP || box.x0 >= t.box.x1 - SNAP);
  for (const grid of ruledGrids(h, v).sort((a, b) => a.ys[0] - b.ys[0])) {
    const table = buildTable(extendGrid(grid, h, v, items), items);
    if (table && free(table.box)) tables.push(table);
  }
  for (const grid of openGrids(h, items)) {
    const table = buildTable(grid, items);
    if (table && free(table.box)) tables.push(table);
  }
  return tables;
}

/** A tabela continua na página seguinte? Junta as linhas e tira o cabeçalho que o documento repete. */
export function continueTable(table: PdfTable, next: PdfTable): PdfTable | null {
  const sameColumns = table.xs.length === next.xs.length && table.xs.every((x, i) => Math.abs(x - next.xs[i]) <= 6);
  if (!sameColumns || table.rows[0].cells.length !== next.rows[0].cells.length) return null;
  const top = table.rows.findIndex((row) => !row.full) + table.headerRows;
  let repeated = 0;
  while (repeated < top && next.rows[repeated]?.cells.join('|') === table.rows[repeated].cells.join('|')) repeated++;
  const rows = next.rows.slice(repeated);

  // A quebra de página caiu no meio de uma célula mesclada e o PDF não a desenhou de novo: as linhas
  // seguintes vêm empurradas para a esquerda. Só desfaço se faltam no fim exatamente as colunas mescladas.
  const merged = Math.max(...table.rows.slice(top).map((row) => row.merged));
  const last = table.rows.at(-1)!;
  for (let i = 0; i < rows.length && merged > 0 && !last.full && rows[i].missing === merged; i++) {
    rows[i] = { ...rows[i], missing: 0, cells: [...last.cells.slice(0, merged), ...rows[i].cells.slice(0, -merged)] };
  }
  return { ...table, rows: [...table.rows, ...rows] };
}

/** Texto longo de ponta a ponta é uma observação, não o nome de um grupo. */
const MAX_GROUP_NAME = 80;

/** A tabela em Markdown, com o título antes e as observações depois. */
export function tableToMarkdown(table: PdfTable): string[] {
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  const start = table.rows.findIndex((row) => !row.full);
  const titles = table.rows.slice(0, start).map((row) => row.cells[0]);
  const width = table.rows[0].cells.length;
  const header = table.headerRows
    ? Array.from({ length: width }, (_, c) => [...new Set(table.rows.slice(start, start + table.headerRows).map((r) => r.cells[c]))].filter(Boolean).join(' · '))
    : ['Campo', 'Valor'];

  const notes: string[] = [];
  const body: { group: string; cells: string[] }[] = [];
  let group = '';
  const rows = table.rows.slice(start + table.headerRows);
  rows.forEach((row, i) => {
    if (!row.full) body.push({ group, cells: row.cells });
    else if (row.cells[0].length > MAX_GROUP_NAME || !rows.slice(i + 1).some((r) => !r.full)) notes.push(row.cells[0]);
    else group = row.cells[0];
  });
  const grouped = body.some((row) => row.group);
  const columns = grouped ? ['Grupo', ...header] : header;
  return [...titles, line(columns), line(columns.map(() => '---')), ...body.map((row) => line(grouped ? [row.group, ...row.cells] : row.cells)), ...notes];
}
