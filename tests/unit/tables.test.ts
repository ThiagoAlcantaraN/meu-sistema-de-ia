import { describe, expect, it } from 'vitest';
import { extractPdfText } from '../../server/rag/pdf';
import { MAX_CHUNK_CHARS, toChars, toTokens } from '../../src/modules/rag/engine/chunkSize';
import { generateChunks, normalizeToMarkdown } from '../../src/modules/rag/engine/chunkingEngine';
import { parseDocumentToJson } from '../../src/modules/rag/engine/documentParser';
import { drawTable, drawText, makeDrawnPdf } from '../support/makePdf';

const read = async (...pages: string[]) => (await extractPdfText(makeDrawnPdf(pages))).text;
const WIDTHS = [150, 180, 80, 80];
const HEADER = ['Modalidade', 'Garantia exigida', 'Taxa', 'Prazo'];

describe('tabela no PDF', () => {
  it('a célula quebrada em duas linhas continua na regra certa', async () => {
    const text = await read(
      [
        drawText('2. Taxas', 50, 800),
        drawTable(780, WIDTHS, [
          HEADER,
          ['Regra 1', 'Nenhuma', '2,89%', '36 meses'],
          [['Regra 2', 'Garantia única'], ['1 bem elegível', '(veículo ou imóvel)'], '1,79%', ['60', 'meses']],
        ]),
        drawText('Fim da seção.', 50, 600),
      ].join('\n')
    );
    expect(text).toContain('| Modalidade | Garantia exigida | Taxa | Prazo |');
    expect(text).toContain('| Regra 2 Garantia única | 1 bem elegível (veículo ou imóvel) | 1,79% | 60 meses |');
    expect(text.startsWith('2. Taxas')).toBe(true);
    expect(text.endsWith('Fim da seção.')).toBe(true);
  });

  it('a célula mesclada se repete em cada linha que ela cobre', async () => {
    const text = await read(drawTable(780, WIDTHS, [HEADER, ['Varejo', 'Score até 600', '3,40%', '24'], [null, 'Score acima de 600', '2,60%', '36']]));
    expect(text).toContain('| Varejo | Score acima de 600 | 2,60% | 36 |');
  });

  it('continua na página seguinte sem repetir o cabeçalho, mesmo com rodapé no meio', async () => {
    const text = await read(
      `${drawTable(780, WIDTHS, [HEADER, ['A', 'a', '1%', '1']])}\n${drawText('Política - Página 1 de 2', 50, 30)}`,
      `${drawTable(780, WIDTHS, [HEADER, ['B', 'b', '2%', '2']])}\n${drawText('Política - Página 2 de 2', 50, 30)}`
    );
    expect(text.split('\n').filter((l) => l.startsWith('|'))).toEqual([
      '| Modalidade | Garantia exigida | Taxa | Prazo |',
      '| --- | --- | --- | --- |',
      '| A | a | 1% | 1 |',
      '| B | b | 2% | 2 |',
    ]);
    expect(text).not.toContain('Página');
  });

  it('célula mesclada cortada pela quebra de página: a linha deslocada volta para as colunas certas', async () => {
    const text = await read(
      drawTable(780, WIDTHS, [HEADER, ['R1', 'Regra 1', '1%', '10'], [null, 'Regra 2', '2%', '20'], ['R2', 'Regra 1', '3%', '30']]),
      // O PDF desenha a linha sem a célula de R2: tudo uma coluna à esquerda, e sem a última.
      `${drawTable(780, WIDTHS, [HEADER])}\n${drawTable(740, WIDTHS.slice(0, 3), [['Regra 2', '4%', '40']])}\n${drawTable(700, WIDTHS, [['R3', 'Regra 1', '5%', '50']])}`
    );
    expect(text).toContain('| R2 | Regra 2 | 4% | 40 |\n| R3 | Regra 1 | 5% | 50 |');
  });

  it('uma célula vazia no fim, com borda, não é linha deslocada', async () => {
    const text = await read(
      drawTable(780, WIDTHS, [HEADER, ['R1', 'Regra 1', '1%', '10'], [null, 'Regra 2', '2%', '20']]),
      drawTable(780, WIDTHS, [HEADER, ['R2', 'Regra 1', '3%', '']])
    );
    expect(text).toContain('| R2 | Regra 1 | 3% |  |');
  });

  it('palavra partida por falta de espaço na célula volta a ser uma só', async () => {
    const text = await read(drawTable(780, [42, 100, 60], [['Tipo', 'Garantia exigida', 'Taxa'], [['Garanti', 'a única'], ['Regra', 'dois'], '2%']]));
    expect(text).toContain('| Garantia única | Regra dois | 2% |');
  });

  it('um quadro com borda em volta de um parágrafo não vira tabela', async () => {
    const text = await read(`50 700 400 60 re S\n${drawText('Atenção: isto é só um aviso.', 60, 740)}\n${drawText('Segunda linha do aviso.', 60, 720)}`);
    expect(text).toBe('Atenção: isto é só um aviso.\nSegunda linha do aviso.');
  });
});

const markdown = (rows: number) =>
  ['## Taxas', '', '| Faixa | Taxa | Prazo |', '| --- | --- | --- |', ...Array.from({ length: rows }, (_, i) => `| Faixa ${i + 1} | ${i + 1},5% | ${i + 12} meses |`)].join('\n');
const chunk = (text: string, type: 'md' | 'csv' = 'md') =>
  generateChunks('doc', 'Documento', text, type, '2026-01-01', { chunkSize: 400, chunkOverlap: 80, defaultAccessProfile: 'Público Interno', topK: 4 });

describe('tamanho em tokens', () => {
  it('650 tokens viram 2.600 caracteres, e o corte respeita esse tamanho', () => {
    expect(toChars(650)).toBe(MAX_CHUNK_CHARS);
    expect(toTokens(650)).toBe(163);
    const text = `## Texto\n${'Uma frase de tamanho normal. '.repeat(400)}`;
    const sizes = generateChunks('d', 'D', text, 'md', '', { chunkSize: toChars(650), chunkOverlap: 0, defaultAccessProfile: 'Público Interno', topK: 4 }).map((c) => c.sizeChars);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(2600);
    expect(Math.max(...sizes)).toBeGreaterThan(2400);
  });
});

describe('tabela no chunking', () => {
  it('tabela pequena fica num chunk só, com o título', () => {
    const chunks = chunk(markdown(3));
    expect(chunks).toHaveLength(1);
    expect(chunks[0].content).toBe(
      '## Taxas\nTabela (3 linhas):\n- Faixa: Faixa 1; Taxa: 1,5%; Prazo: 12 meses\n- Faixa: Faixa 2; Taxa: 2,5%; Prazo: 13 meses\n- Faixa: Faixa 3; Taxa: 3,5%; Prazo: 14 meses'
    );
  });

  it('tabela grande: nenhuma linha se perde nem é cortada, e todas levam o nome das colunas', () => {
    const chunks = chunk(markdown(60));
    expect(chunks.length).toBeGreaterThan(3);
    const lines = chunks.flatMap((c) => c.content.split('\n').filter((l) => l.startsWith('- ')));
    expect(lines).toEqual(Array.from({ length: 60 }, (_, i) => `- Faixa: Faixa ${i + 1}; Taxa: ${i + 1},5%; Prazo: ${i + 12} meses`));
    for (const c of chunks) expect(c.content.length).toBeLessThanOrEqual(400);
  });

  it('o texto em volta da tabela continua inteiro', () => {
    const all = chunk(`${markdown(20)}\n\nDepois da tabela vem uma ressalva.`).map((c) => c.content).join('\n');
    expect(all).toContain('Depois da tabela vem uma ressalva.');
  });

  it('no JSON, cada linha vira um objeto de coluna e valor', () => {
    const parsed = parseDocumentToJson(
      { id: '1', title: 'T', fileName: 't.pdf', sourceType: 'pdf', sizeBytes: 1, uploadedAt: '', markdownContent: markdown(1) },
      'Público Interno'
    );
    expect(parsed.secoes[0].tabelas).toEqual([[{ Faixa: 'Faixa 1', Taxa: '1,5%', Prazo: '12 meses' }]]);
  });

  it('CSV com perfil por linha: a linha restrita só existe no perfil dela', () => {
    const csv = 'item,valor,perfil\nBásico,10,Público Interno\nSecreto,99,Diretoria & Segurança';
    const open = chunk(normalizeToMarkdown(csv, 'Planilha', 'csv'), 'csv').filter((c) => c.metadata.accessProfile === 'Público Interno');
    expect(open.map((c) => c.content).join('\n')).toContain('Básico');
    expect(open.map((c) => c.content).join('\n')).not.toContain('Secreto');
  });

  it('título de coluna em maiúsculas não vira título de seção', () => {
    const text = normalizeToMarkdown('Texto antes.\n\n| MODALIDADE | TAXA |\n| --- | --- |\n| A | 1% |', 'Documento', 'pdf');
    expect(text).toContain('\n| MODALIDADE | TAXA |');
  });
});
