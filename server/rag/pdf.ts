/**
 * Extração de texto de PDF para a ingestão do RAG.
 *
 * O navegador não consegue ler um PDF como texto (file.text() devolve os bytes
 * binários), então o arquivo vem para cá, o unpdf (pdf.js empacotado para
 * servidor) extrai o texto de cada página e o resto do caminho é o mesmo de um
 * .txt: normalização para Markdown, chunks e embeddings. As tabelas são
 * remontadas pela posição do texto na página (pdfTables.ts).
 */
import { getDocumentProxy, getResolvedPDFJS } from 'unpdf';
import { continueTable, findTables, mayHaveTable, tableToMarkdown, type PdfTable, type Rule, type TextItem } from './pdfTables';

export const MAX_PDF_BYTES = 15 * 1024 * 1024;

export class PdfError extends Error {}

export interface PdfText {
  text: string;
  pages: number;
  /** Quantas tabelas foram remontadas. */
  tables: number;
}

/** O que uma página tem, na ordem de leitura: linhas de texto e tabelas. */
type PageBlock = string | PdfTable;

const PDF_MAGIC = '%PDF-';

/** "Página 1 de 2": em documento curto, só isto (ou o texto idêntico) prova que a linha é rodapé. */
const PAGE_OF = /p[áa]g(e|ina|\.)?\s*\d+|\d+\s*(de|of|\/)\s*\d+\s*$/i;
/** Quantas linhas do topo e do pé de cada página podem ser cabeçalho ou rodapé. */
const MARGIN_LINES = 3;
/** Linha de sumário: "3.2 Prazos ........ 14". */
const TOC_LINE = /\.{4,}\s*\d+$|(\s\.){4,}\s*\d+$/;
const PAGE_NUMBER = /^(p[áa]g(ina)?\.?\s*)?\d+(\s*(de|\/)\s*\d+)?$/i;
/** "a) item" começa com minúscula, mas é um item de lista e não a continuação da frase. */
const LIST_ITEM = /^([a-z]{1,4}\)|[-•*–])\s/;
/** Pronome depois do hífen: "refere-" + "se" continua "refere-se". */
const ENCLITIC = /^(se|me|te|nos|vos|lhe|lhes|o|a|os|as|lo|la|los|las|no|na)\b/;

/** Início de artigo, capítulo ou item numerado: nunca é continuação da linha de cima. */
const NEW_BLOCK = /^(art\.|artigo|§|par[áa]grafo|t[íi]tulo|cap[íi]tulo|se[çc][ãa]o|anexo|[IVXLCDM]+\s*[-–]|\d)/i;

/**
 * A linha de baixo continua a frase? Sim se começa com minúscula. Se começa com
 * maiúscula (um nome próprio), só quando a de cima foi até a margem direita.
 */
function continues(next: string, previousIsFull: boolean): boolean {
  if (LIST_ITEM.test(next)) return false;
  if (/^[a-zà-ÿ(]/.test(next)) return true;
  return previousIsFull && !NEW_BLOCK.test(next) && next !== next.toUpperCase();
}

/**
 * Limpa o que o PDF tem de página e não de conteúdo: cabeçalho e rodapé que se
 * repetem, número de página, linhas de sumário e a quebra de linha no meio da
 * frase (o PDF guarda linhas, não parágrafos). Sem isso, o rodapé vira texto de
 * dezenas de chunks e o corte cai no meio das frases.
 */
export function cleanPages(pages: (string | PageBlock[])[]): string {
  const blocks = pages.map((page) =>
    (typeof page === 'string' ? [page] : page)
      .flatMap((block): PageBlock[] => (typeof block === 'string' ? block.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()) : [block]))
      .filter(Boolean)
  );
  // Os dígitos saem da comparação: "Página 3" e "Página 4" são o mesmo rodapé.
  const key = (line: string) => line.replace(/\d+/g, '#');
  const isMargin = (i: number, total: number) => i < MARGIN_LINES || i >= total - MARGIN_LINES;

  const seen = new Map<string, number>();
  for (const page of blocks) {
    const margins = page.filter((block, i): block is string => typeof block === 'string' && isMargin(i, page.length));
    for (const k of new Set(margins.map(key))) seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  const repeated = (line: string) => {
    const times = seen.get(key(line)) ?? 0;
    return pages.length >= 4 ? times >= pages.length / 2 : pages.length > 1 && times === pages.length && PAGE_OF.test(line);
  };

  // A largura da coluna de texto: quase todas as linhas de um parágrafo chegam perto dela.
  const lengths = blocks.flat().flatMap((b) => (typeof b === 'string' ? [b.length] : [])).sort((x, y) => x - y);
  const width = lengths[Math.floor(lengths.length * 0.9)] ?? 0;
  const isFull = (line: string) => width >= 50 && line.length >= width * 0.85;

  let text = '';
  let previous: string | null = '';
  /** A última tabela espera: ela pode continuar na página seguinte. */
  let table: PdfTable | null = null;
  const flushTable = () => {
    if (!table) return;
    text += `${text ? '\n\n' : ''}${tableToMarkdown(table).join('\n')}\n`;
    table = null;
    previous = null;
  };
  for (const page of blocks) {
    const kept = page.filter((block, i) => {
      if (typeof block !== 'string') return true;
      if (TOC_LINE.test(block)) return false;
      return !(isMargin(i, page.length) && (PAGE_NUMBER.test(block) || repeated(block)));
    });
    kept.forEach((block, i) => {
      if (typeof block !== 'string') {
        const joined: PdfTable | null = table && i === 0 ? continueTable(table, block) : null;
        if (!joined) flushTable();
        table = joined ?? block;
        return;
      }
      flushTable();
      if (!text) text = block;
      else if (previous !== null && continues(block, isFull(previous)) && !/[.:;!?]$/.test(text)) {
        const hyphenated = /[a-zà-ÿ]-$/.test(text);
        if (!hyphenated) text += ` ${block}`;
        else text = ENCLITIC.test(block) ? text + block : text.slice(0, -1) + block;
      } else text += (i === 0 ? '\n\n' : '\n') + block; // Página nova = fronteira de parágrafo.
      previous = block;
    });
  }
  flushTable();
  return text.trim();
}

type PdfPage = Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>['getPage']>>;
type Matrix = number[];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Os traços retos desenhados na página: bordas, linhas e contornos de fundo colorido. */
async function drawnRules(page: PdfPage, viewport: Matrix): Promise<{ horizontal: Rule[]; vertical: Rule[] }> {
  const { OPS } = await getResolvedPDFJS();
  const { fnArray, argsArray } = await page.getOperatorList();
  const horizontal: Rule[] = [];
  const vertical: Rule[] = [];
  const segment = (a: number[], b: number[]) => {
    const [dx, dy] = [Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
    if (dy < 1 && dx >= 4) horizontal.push({ at: (a[1] + b[1]) / 2, from: Math.min(a[0], b[0]), to: Math.max(a[0], b[0]) });
    if (dx < 1 && dy >= 4) vertical.push({ at: (a[0] + b[0]) / 2, from: Math.min(a[1], b[1]), to: Math.max(a[1], b[1]) });
  };

  let matrix = viewport;
  const stack: Matrix[] = [];
  fnArray.forEach((fn: number, i: number) => {
    const args = argsArray[i];
    if (fn === OPS.save) stack.push(matrix);
    else if (fn === OPS.restore) matrix = stack.pop() ?? matrix;
    else if (fn === OPS.transform) matrix = multiply(matrix, args);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(matrix);
      if (args[0]) matrix = multiply(matrix, args[0]);
    } else if (fn === OPS.paintFormXObjectEnd) matrix = stack.pop() ?? matrix;
    // endPath só recorta a página: não desenha nada.
    else if (fn === OPS.constructPath && args[0] !== OPS.endPath) {
      const path: ArrayLike<number> = args[1]?.[0] ?? [];
      const point = (p: number) => {
        const [x, y] = [path[p], path[p + 1]];
        return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
      };
      let start = [0, 0];
      let current = [0, 0];
      // Os comandos do pdf.js: 0 mover, 1 reta, 2 curva, 3 curva quadrática, 4 fechar.
      for (let p = 0; p < path.length; ) {
        const command = path[p++];
        if (command === 0) {
          start = current = point(p);
          p += 2;
        } else if (command === 1) {
          const to = point(p);
          segment(current, to);
          current = to;
          p += 2;
        } else if (command === 2 || command === 3) {
          p += command === 2 ? 6 : 4;
          current = point(p - 2);
        } else if (command === 4) {
          segment(current, start);
          current = start;
        } else break;
      }
    }
  });
  return { horizontal, vertical };
}

async function readPage(page: PdfPage): Promise<PageBlock[]> {
  const viewport = page.getViewport({ scale: 1 }).transform as Matrix;
  const items = (await page.getTextContent()).items.flatMap((item) => ('str' in item ? [item] : []));
  const placed = items.map((item): TextItem | null => {
    const m = multiply(viewport, item.transform);
    // Texto em pé (na lateral da página) não entra em tabela.
    if (!item.str.trim() || Math.abs(m[1]) > Math.abs(m[0]) * 0.1) return null;
    return { text: item.str, x0: m[4], x1: m[4] + item.width, y: m[5], size: Math.hypot(m[2], m[3]) || 10, font: item.fontName };
  });
  const positioned = placed.filter((item): item is TextItem => item !== null);

  let tables: PdfTable[] = [];
  if (mayHaveTable(positioned)) {
    const rules = await drawnRules(page, viewport);
    tables = findTables(positioned, rules.horizontal, rules.vertical);
  }

  // Na ordem do PDF: o texto de fora segue como estava, e cada tabela entra onde o primeiro texto dela apareceu.
  const blocks: PageBlock[] = [];
  const used = new Set<PdfTable>();
  let text = '';
  items.forEach((item, i) => {
    const at = placed[i];
    const y = at ? at.y - at.size * 0.35 : 0;
    const x = at ? (at.x0 + at.x1) / 2 : 0;
    const table = at && tables.find(({ box }) => y > box.y0 && y < box.y1 && x > box.x0 - 4 && x < box.x1 + 4);
    if (!table) {
      text += item.str + (item.hasEOL ? '\n' : '');
      return;
    }
    if (used.has(table)) return;
    used.add(table);
    blocks.push(text, table);
    text = '';
  });
  return [...blocks, text];
}

export async function extractPdfText(bytes: Buffer): Promise<PdfText> {
  if (bytes.length === 0) throw new PdfError('O arquivo está vazio.');
  if (bytes.length > MAX_PDF_BYTES) throw new PdfError('O PDF passa de 15 MB.');
  if (bytes.subarray(0, 1024).toString('latin1').indexOf(PDF_MAGIC) === -1) {
    throw new PdfError('O arquivo não é um PDF válido.');
  }

  const pages: PageBlock[][] = [];
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    // Uma página por vez, soltando cada uma: 300 páginas de uma vez não cabem na memória do plano gratuito.
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      pages.push(await readPage(page));
      page.cleanup();
    }
    await pdf.loadingTask.destroy();
  } catch {
    throw new PdfError('Não consegui ler este PDF. Ele pode estar corrompido ou protegido por senha.');
  }

  const text = cleanPages(pages);

  if (!text) {
    throw new PdfError('Este PDF não tem texto selecionável (parece ser uma imagem escaneada).');
  }
  return { text, pages: pages.length, tables: text.split('\n').filter((line) => /^\| ---/.test(line)).length };
}
