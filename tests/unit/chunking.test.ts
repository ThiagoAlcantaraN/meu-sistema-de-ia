import { describe, expect, it } from 'vitest';
import { generateChunks, normalizeToMarkdown, splitMarkdownIntoSections } from '../../src/modules/rag/engine/chunkingEngine';

const SIZE = 400;
const OVERLAP = 80;
const chunk = (markdown: string) =>
  generateChunks('doc', 'Documento', markdown, 'md', '2026-01-01', {
    chunkSize: SIZE,
    chunkOverlap: OVERLAP,
    defaultAccessProfile: 'Público Interno',
    topK: 4,
  });
const headings = (text: string) =>
  splitMarkdownIntoSections(normalizeToMarkdown(text, 'Documento', 'txt'), 'Público Interno').map((s) => s.heading);

describe('chunking', () => {
  const sentences = Array.from({ length: 60 }, (_, i) => `Frase número ${i} com algum conteúdo.`);
  const chunks = chunk(`# Documento\n\n## Regras\n\n${sentences.join(' ')}`);

  it('não perde nenhuma frase', () => {
    const all = chunks.map((c) => c.content).join('\n');
    for (const sentence of sentences) expect(all).toContain(sentence);
  });

  it('corta no fim da frase e respeita o tamanho', () => {
    for (const c of chunks) {
      expect(c.content.endsWith('.')).toBe(true);
      expect(c.content.length).toBeLessThanOrEqual(SIZE + OVERLAP + 1);
    }
  });

  it('cada chunk começa com o fim do anterior (overlap)', () => {
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].overlapPrefix.length).toBeGreaterThan(0);
      expect(chunks[i - 1].content.endsWith(chunks[i].overlapPrefix)).toBe(true);
    }
  });

  it('nunca mistura seções nem perfis de acesso no mesmo chunk', () => {
    const mixed = chunk('## Aberto\n\nTexto público.\n\n<!-- rbac: Diretoria & Segurança -->\n## Fechado\n\nTexto secreto.');
    expect(mixed.map((c) => [c.metadata.sectionHeading, c.metadata.accessProfile])).toEqual([
      ['Aberto', 'Público Interno'],
      ['Fechado', 'Diretoria & Segurança'],
    ]);
    expect(mixed[0].content).not.toContain('secreto');
  });
});

describe('títulos de documentos reais (texto sem Markdown)', () => {
  it('reconhece capítulos e seções, e a seção leva o nome do capítulo', () => {
    const text = [
      'CAPÍTULO I',
      'DISPOSIÇÕES GERAIS',
      'Art. 1º Esta norma trata de compras.',
      '',
      'CAPÍTULO II',
      'DOS PRAZOS',
      'Seção I',
      'Da entrega',
      'Art. 2º A entrega ocorre em 30 dias.',
    ].join('\n');
    expect(headings(text)).toEqual(['CAPÍTULO I · DISPOSIÇÕES GERAIS', 'CAPÍTULO II · DOS PRAZOS › Seção I · Da entrega']);
  });

  it('reconhece numeração em níveis', () => {
    const text = '3. Prazos\nOs prazos valem para todos.\n3.1 Prazo de resposta\nCinco dias úteis.';
    expect(headings(text)).toEqual(['3. Prazos', '3. Prazos › 3.1 Prazo de resposta']);
  });

  it('lista numerada continua sendo texto, e nenhum item se perde', () => {
    const items = ['1. Abrir o sistema', '2. Enviar o arquivo', '3. Conferir o resultado'];
    const text = ['Passos', ...items, 'Depois disso, aguarde.'].join('\n');
    expect(headings(text)).toEqual(['Documento']);
    const all = chunk(normalizeToMarkdown(text, 'Documento', 'txt')).map((c) => c.content).join('\n');
    for (const item of items) expect(all).toContain(item);
  });

  it('frase que começa com número não vira título', () => {
    expect(headings('30 dias é o prazo padrão para o pagamento.\nVale para todos.')).toEqual(['Documento']);
  });
});
