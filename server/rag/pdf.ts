/**
 * Extração de texto de PDF para a ingestão do RAG.
 *
 * O navegador não consegue ler um PDF como texto (file.text() devolve os bytes
 * binários), então o arquivo vem para cá, o unpdf (pdf.js empacotado para
 * servidor) extrai o texto de cada página e o resto do caminho é o mesmo de um
 * .txt: normalização para Markdown, chunks e embeddings.
 */
import { extractText } from 'unpdf';

export const MAX_PDF_BYTES = 5 * 1024 * 1024;

export class PdfError extends Error {}

export interface PdfText {
  text: string;
  pages: number;
}

const PDF_MAGIC = '%PDF-';

export async function extractPdfText(bytes: Buffer): Promise<PdfText> {
  if (bytes.length === 0) throw new PdfError('O arquivo está vazio.');
  if (bytes.length > MAX_PDF_BYTES) throw new PdfError('O PDF passa de 5 MB.');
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

  // Uma linha em branco entre páginas vira fronteira de parágrafo para o chunking.
  const text = pages
    .map((page) => page.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim())
    .filter(Boolean)
    .join('\n\n');

  if (!text) {
    throw new PdfError('Este PDF não tem texto selecionável (parece ser uma imagem escaneada).');
  }
  return { text, pages: totalPages };
}
