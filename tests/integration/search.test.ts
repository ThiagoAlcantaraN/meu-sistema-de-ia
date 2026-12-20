/**
 * Busca híbrida no Postgres de verdade: o SQL, o índice de texto em português,
 * o pgvector e o filtro de acesso.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../../server/db/pool';
import { runMigrations } from '../../server/db/migrate';
import { ingestDocument, reindexDocument, type IngestInput } from '../../server/rag/ingest';
import { hybridSearch } from '../../server/rag/search';
import type { AccessProfile } from '../../src/shared/types/domain';

const doc = (fileName: string, rawContent: string, changes: Partial<IngestInput> = {}): IngestInput => ({
  title: fileName,
  fileName,
  sourceType: 'md',
  rawContent,
  defaultProfile: 'Público Interno',
  chunkSize: 400,
  chunkOverlap: 50,
  ...changes,
});

const search = async (query: string, accessProfile: AccessProfile, documentId: string | null = null) => {
  const result = await hybridSearch({ query, accessProfile, documentId, topN: 4, source: 'pipeline' });
  return { ...result, texts: result.hits.map((h) => h.content).join('\n') };
};

const POLICY = `# Política

## Reembolso

O pedido de reembolso deve ser feito em até 30 dias.

<!-- rbac: Engenharia -->
## Chaves

As chaves do banco são trocadas a cada 90 dias.

<!-- rbac: Diretoria & Segurança -->
## Aquisições

A compra da empresa Alfa foi aprovada por 12 milhões.
`;

describe('migrações', () => {
  it('rodar de novo não aplica nada', async () => {
    expect(await runMigrations()).toEqual([]);
  });
});

describe('busca híbrida', () => {
  beforeAll(async () => {
    await ingestDocument(doc('politica.md', POLICY));
  });

  it('acha o trecho pelas duas buscas e o põe em primeiro', async () => {
    const { hits } = await search('Qual o prazo do reembolso?', 'Público Interno');
    expect(hits[0].content).toContain('30 dias');
    expect(hits[0].lexical).not.toBeNull();
    expect(hits[0].semantic).not.toBeNull();
  });

  it('a busca por palavras entende variação (pedidos → pedido)', async () => {
    const { hits } = await search('pedidos', 'Público Interno');
    expect(hits.find((h) => h.lexical)?.content).toContain('pedido');
  });

  const secret = 'Por quanto foi aprovada a compra da empresa Alfa?';

  it.each<AccessProfile>(['Público Interno', 'Engenharia', 'Jurídico & Compliance'])(
    '%s nunca recebe o trecho da diretoria, nem perguntando por ele',
    async (profile) => {
      const result = await search(secret, profile);
      expect(result.texts).not.toContain('12 milhões');
      expect(result.blockedByAccess).toBeGreaterThan(0);
    }
  );

  it('a diretoria recebe', async () => {
    expect((await search(secret, 'Diretoria & Segurança')).texts).toContain('12 milhões');
  });

  it('escolher o documento pelo id não contorna o filtro de acesso', async () => {
    const { rows } = await pool!.query<{ id: string }>("SELECT id FROM rag.documents WHERE file_name = 'politica.md'");
    expect((await search(secret, 'Público Interno', rows[0].id)).texts).not.toContain('12 milhões');
  });

  it('pergunta com aspas e símbolos não quebra o SQL', async () => {
    await expect(search("'; DROP TABLE rag.chunks; -- & | !", 'Público Interno')).resolves.toBeDefined();
    const { rows } = await pool!.query<{ n: number }>('SELECT count(*)::int AS n FROM rag.chunks');
    expect(rows[0].n).toBe(3);
  });
});

describe('versões de um documento', () => {
  it('o mesmo conteúdo não é indexado duas vezes', async () => {
    const first = await ingestDocument(doc('norma.md', '## Multa\n\nA multa contratual é de 2%.'));
    const again = await ingestDocument(doc('norma.md', '## Multa\n\nA multa contratual é de 2%.'));
    expect(again).toMatchObject({ id: first.id, created: false });
  });

  it('o mesmo nome com outro conteúdo vira a versão 2, e a busca só vê a nova', async () => {
    const result = await ingestDocument(doc('norma.md', '## Multa\n\nA multa contratual é de 5%.'));
    expect(result).toMatchObject({ created: true, version: 2, replaced: 1 });
    const { texts } = await search('Qual a multa contratual?', 'Público Interno');
    expect(texts).toContain('5%');
    expect(texts).not.toContain('2%');
  });

  it('reindexar troca os chunks e mantém o documento', async () => {
    const body = Array.from({ length: 40 }, (_, i) => `Regra ${i} do manual de compras.`).join(' ');
    const { id } = await ingestDocument(doc('manual.md', `## Compras\n\n${body}`));
    const count = async () =>
      (await pool!.query<{ n: number }>('SELECT count(*)::int AS n FROM rag.chunks WHERE document_id = $1', [id])).rows[0].n;
    const before = await count();
    await reindexDocument(id, { chunkSize: 900, chunkOverlap: 50, defaultProfile: 'Público Interno' });
    expect(await count()).toBeLessThan(before);
  });
});

describe('documento grande', () => {
  it('grava mais de um lote de chunks, na ordem e sem perder nenhum', async () => {
    const chapters = Array.from(
      { length: 320 },
      (_, i) => `## Artigo ${i + 1}\n\nO artigo ${i + 1} trata do item ${i + 1} do regulamento.`
    );
    const result = await ingestDocument(doc('regulamento.md', chapters.join('\n\n')));
    expect(result.stats).toMatchObject({ sections: 320, chunks: 320 });
    const { rows } = await pool!.query<{ chunk_index: number; section_heading: string }>(
      'SELECT chunk_index, section_heading FROM rag.chunks WHERE document_id = $1 ORDER BY chunk_index',
      [result.id]
    );
    expect(rows).toHaveLength(320);
    expect(rows[250]).toEqual({ chunk_index: 250, section_heading: 'Artigo 251' });
  });
});
