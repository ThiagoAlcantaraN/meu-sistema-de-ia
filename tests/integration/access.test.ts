/** Quem vê cada seção: a mudança do dono vale na busca, na hora, e resiste a uma reindexação. */
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app';
import { ingestDocument, reindexDocument } from '../../server/rag/ingest';
import { hybridSearch } from '../../server/rag/search';
import type { AccessProfile } from '../../src/shared/types/domain';
import { asOwner } from '../support/owner';

const app = createApp();
const params = { defaultProfile: 'Público Interno' as const, chunkSize: 400, chunkOverlap: 50 };
let id = '';

const profiles = async () => {
  const { body } = await request(app).get(`/api/rag/documents/${id}`);
  return Object.fromEntries(body.chunks.map((c: { section_heading: string; access_profile: string }) => [c.section_heading, c.access_profile]));
};
const finds = async (accessProfile: AccessProfile) => {
  const { hits } = await hybridSearch({ query: 'Qual a alçada da diretoria?', accessProfile, documentId: id, topN: 4, source: 'pipeline' });
  return hits.some((h) => h.content.includes('12 milhões'));
};
const setAccess = (section: string, profile: string) => request(app).patch(`/api/rag/documents/${id}/access`).send({ section, profile });

beforeAll(async () => {
  const rawContent = '1. Objetivo\nEste texto é de todos.\n2. Alçadas\nA alçada da diretoria é de 12 milhões.\n3. Prazos\nO prazo é de 30 dias.';
  id = (await ingestDocument({ ...params, title: 'Política', fileName: 'acesso.pdf', sourceType: 'pdf', rawContent })).id;
});

describe('permissão por seção', () => {
  it('visitante não muda, e pedido inválido é recusado', async () => {
    expect((await setAccess('2. Alçadas', 'Engenharia')).status).toBe(403);
    expect((await asOwner(setAccess('2. Alçadas', 'Todo mundo'))).status).toBe(400);
    expect((await asOwner(setAccess('Não existe', 'Engenharia'))).status).toBe(404);
    expect(await finds('Público Interno')).toBe(true);
  });

  it('só a seção escolhida muda, e a busca passa a respeitar', async () => {
    expect((await asOwner(setAccess('2. Alçadas', 'Diretoria & Segurança'))).body).toEqual({ chunks: 1 });
    expect(await profiles()).toEqual({ '1. Objetivo': 'Público Interno', '2. Alçadas': 'Diretoria & Segurança', '3. Prazos': 'Público Interno' });
    expect(await finds('Público Interno')).toBe(false);
    expect(await finds('Engenharia')).toBe(false);
    expect(await finds('Diretoria & Segurança')).toBe(true);
  });

  it('continua valendo depois de reindexar, e as outras seções seguem o novo padrão', async () => {
    await reindexDocument(id, { ...params, defaultProfile: 'Engenharia' });
    expect(await profiles()).toEqual({ '1. Objetivo': 'Engenharia', '2. Alçadas': 'Diretoria & Segurança', '3. Prazos': 'Engenharia' });
  });

  it('dá para voltar atrás', async () => {
    await asOwner(setAccess('2. Alçadas', 'Engenharia'));
    const { body } = await request(app).get(`/api/rag/documents/${id}`);
    expect(new Set(Object.values(await profiles()))).toEqual(new Set(['Engenharia']));
    expect(body.document.parsed_markdown).not.toContain('rbac');
    expect(body.chunks[0].embedding_preview).toHaveLength(4);
  });
});
