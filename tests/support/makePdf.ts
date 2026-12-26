/**
 * Gera um PDF simples e válido a partir de linhas de texto, uma lista por
 * página. Evita guardar arquivos binários no repositório.
 */
export const makePdf = (pages: string[][]): Buffer =>
  makeDrawnPdf(pages.map((lines) => `BT /F1 10 Tf 14 TL 50 800 Td\n${lines.map((line) => `(${escape(line)}) Tj T*`).join('\n')}\nET`));

const escape = (text: string) => text.replace(/[\\()]/g, '\\$&');
const put = (text: string, x: number, y: number) => `BT /F1 10 Tf ${x} ${y} Td (${escape(text)}) Tj ET`;

/** Uma célula com várias linhas é uma lista; null continua a célula de cima (mesclada). */
type Cell = string | string[] | null;

/** Uma tabela com bordas, a partir do y do topo. Cada linha tem 40 pontos de altura. */
export function drawTable(top: number, widths: number[], rows: Cell[][]): string {
  const xs = widths.reduce((all, w) => [...all, all.at(-1)! + w], [50]);
  const out: string[] = [];
  rows.forEach((row, r) => {
    const y = top - r * 40;
    row.forEach((cell, c) => {
      if (cell === null) return;
      out.push(`${xs[c]} ${y} m ${xs[c + 1]} ${y} l S`);
      [cell].flat().forEach((text, i) => out.push(put(text, xs[c] + 4, y - 14 - i * 12)));
    });
    for (const x of xs) out.push(`${x} ${y} m ${x} ${y - 40} l S`);
  });
  const bottom = top - rows.length * 40;
  out.push(`${xs[0]} ${bottom} m ${xs.at(-1)} ${bottom} l S`);
  return out.join('\n');
}

export const drawText = put;

/** O mesmo, com o conteúdo de cada página já em comandos de desenho do PDF. */
export function makeDrawnPdf(pages: string[]): Buffer {
  const objects: string[] = [];
  const pageId = (i: number) => 4 + i * 2;
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  pages.forEach((stream, i) => {
    objects[pageId(i)] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId(i) + 1} 0 R >>`;
    objects[pageId(i) + 1] = `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}
