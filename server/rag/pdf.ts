/**
 * Extração de texto de PDF para a ingestão do RAG.
 *
 * O navegador não consegue ler um PDF como texto (file.text() devolve os bytes
 * binários), então o arquivo vem para cá, o unpdf (pdf.js empacotado para
 * servidor) extrai o texto de cada página e o resto do caminho é o mesmo de um
 * .txt: normalização para Markdown, chunks e embeddings.
 */
import { extractText } from 'unpdf';

export const MAX_PDF_BYTES = 15 * 1024 * 1024;

export class PdfError extends Error {}

export interface PdfText {
  text: string;
  pages: number;
}

const PDF_MAGIC = '%PDF-';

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
export function cleanPages(pages: string[]): string {
  const lines = pages.map((page) => page.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean));
  // Os dígitos saem da comparação: "Página 3" e "Página 4" são o mesmo rodapé.
  const key = (line: string) => line.replace(/\d+/g, '#');
  const isMargin = (i: number, total: number) => i < MARGIN_LINES || i >= total - MARGIN_LINES;

  const seen = new Map<string, number>();
  for (const page of lines) {
    for (const k of new Set(page.filter((_, i) => isMargin(i, page.length)).map(key))) seen.set(k, (seen.get(k) ?? 0) + 1);
  }
  const repeated = (line: string) => pages.length >= 4 && (seen.get(key(line)) ?? 0) >= pages.length / 2;

  // A largura da coluna de texto: quase todas as linhas de um parágrafo chegam perto dela.
  const lengths = lines.flat().map((l) => l.length).sort((a, b) => a - b);
  const width = lengths[Math.floor(lengths.length * 0.9)] ?? 0;
  const isFull = (line: string) => width >= 50 && line.length >= width * 0.85;

  let text = '';
  let previous = '';
  for (const page of lines) {
    const kept = page.filter((line, i) => {
      if (TOC_LINE.test(line)) return false;
      return !(isMargin(i, page.length) && (PAGE_NUMBER.test(line) || repeated(line)));
    });
    kept.forEach((line, i) => {
      if (!text) text = line;
      else if (continues(line, isFull(previous)) && !/[.:;!?]$/.test(text)) {
        const hyphenated = /[a-zà-ÿ]-$/.test(text);
        if (!hyphenated) text += ` ${line}`;
        else text = ENCLITIC.test(line) ? text + line : text.slice(0, -1) + line;
      } else text += (i === 0 ? '\n\n' : '\n') + line; // Página nova = fronteira de parágrafo.
      previous = line;
    });
  }
  return text;
}

export async function extractPdfText(bytes: Buffer): Promise<PdfText> {
  if (bytes.length === 0) throw new PdfError('O arquivo está vazio.');
  if (bytes.length > MAX_PDF_BYTES) throw new PdfError('O PDF passa de 15 MB.');
  if (bytes.subarray(0, 1024).toString('latin1').indexOf(PDF_MAGIC) === -1) {
    throw new PdfError('O arquivo não é um PDF válido.');
  }

  let pages: string[];
  let totalPages: number;
  try {
    const result = await extractText(new Uint8Array(bytes), { mergePages: false });
    pages = result.text;
    totalPages = result.totalPages;
  } catch {
    throw new PdfError('Não consegui ler este PDF. Ele pode estar corrompido ou protegido por senha.');
  }

  const text = cleanPages(pages);

  if (!text) {
    throw new PdfError('Este PDF não tem texto selecionável (parece ser uma imagem escaneada).');
  }
  return { text, pages: totalPages };
}
