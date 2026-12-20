import { describe, expect, it } from 'vitest';
import { cleanPages, extractPdfText } from '../../server/rag/pdf';
import { makePdf } from '../support/makePdf';

describe('leitura de PDF', () => {
  it('extrai o texto com acentos e conta as páginas', async () => {
    const { text, pages } = await extractPdfText(makePdf([['Política de Férias', 'O prazo é de 30 dias.'], ['Exceções na página dois.']]));
    expect(pages).toBe(2);
    expect(text).toContain('O prazo é de 30 dias.');
    expect(text).toContain('Exceções na página dois.');
  });

  it('recusa arquivo que não é PDF, com mensagem clara', async () => {
    await expect(extractPdfText(Buffer.from('<html>'))).rejects.toThrow('não é um PDF válido');
  });

  it('avisa quando o PDF não tem texto, em vez de indexar um documento vazio', async () => {
    await expect(extractPdfText(makePdf([[]]))).rejects.toThrow('não tem texto selecionável');
  });
});

describe('limpeza do que é página e não conteúdo', () => {
  it('tira cabeçalho, rodapé e número de página repetidos', () => {
    const parts = ['A', 'B', 'C', 'D'];
    const text = cleanPages(parts.map((p, i) => `Empresa X - Norma interna\nConteúdo da parte ${p}.\nPágina ${i + 1} de 4`));
    expect(text).not.toContain('Norma interna');
    expect(text).not.toContain('Página');
    for (const p of parts) expect(text).toContain(`Conteúdo da parte ${p}.`);
  });

  it('tira as linhas do sumário', () => {
    expect(cleanPages(['1. Prazos .............. 3\n2. Multas . . . . . . 7\nTexto de verdade.'])).toBe('Texto de verdade.');
  });

  it('junta a frase quebrada no fim da linha e entre páginas', () => {
    expect(cleanPages(['O prazo para\nentrega é curto.'])).toBe('O prazo para entrega é curto.');
    expect(cleanPages(['O prazo para', 'entrega é curto.'])).toBe('O prazo para entrega é curto.');
  });

  it('junta também quando a linha de baixo começa com nome próprio, mas nunca engole um título', () => {
    const full = 'O pedido deve ser respondido em até dez dias corridos pelo Núcleo de';
    expect(cleanPages([`${full}\nTecnologia, por escrito.`])).toBe(`${full} Tecnologia, por escrito.`);
    expect(cleanPages([`${full}\nCAPÍTULO II\nDOS PRAZOS`])).toBe(`${full}\nCAPÍTULO II\nDOS PRAZOS`);
  });

  it('refaz a palavra hifenizada, mas mantém o pronome', () => {
    expect(cleanPages(['docu-\nmentos'])).toBe('documentos');
    expect(cleanPages(['refere-\nse ao prazo'])).toBe('refere-se ao prazo');
  });

  it('mantém itens de lista em linhas separadas', () => {
    const list = 'Documentos exigidos\na) identidade\nb) comprovante';
    expect(cleanPages([list])).toBe(list);
  });
});
