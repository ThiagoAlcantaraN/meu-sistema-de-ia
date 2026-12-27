/** O trecho que responde pode chegar da fusão atrás de muitas linhas parecidas: o reranking precisa ver todos. */
import { expect, it } from 'vitest';
import { ingestDocument } from '../../server/rag/ingest';
import { hybridSearch } from '../../server/rag/search';

it('todos os candidatos da fusão são reavaliados, não só os 10 primeiros', async () => {
  const rows = Array.from({ length: 80 }, (_, i) => `| R${i} | ${i * 10} | Garantia Única | ${i},79% | Gerência |`).join('\n');
  const rawContent = `# Taxas\n\n## 1. Matriz\n\n| Risco | Score | Garantia | Taxa | Alçada |\n| --- | --- | --- | --- | --- |\n${rows}\n\n## 2. Regra\n\nUm veículo quitado vale como garantia única.`;
  const { id } = await ingestDocument({ title: 'Taxas', fileName: 'rerank.md', sourceType: 'md', rawContent, defaultProfile: 'Público Interno', chunkSize: 400, chunkOverlap: 50 });

  const { hits, reranked } = await hybridSearch({ query: 'Qual a taxa com garantia única de veículo quitado?', accessProfile: 'Público Interno', documentId: id, topN: 4 });

  expect(hits.length).toBeGreaterThan(10);
  expect(reranked.map((r) => r.chunkId).sort()).toEqual(hits.map((h) => h.chunkId).sort());
});
