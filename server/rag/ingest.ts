/**
 * Ingestão de um documento na base vetorial:
 * parse (Markdown e JSON) → chunking com overlap → embeddings (Cohere) → Postgres.
 *
 * O parse e o chunking usam o mesmo código do front-end (src/modules/rag/engine),
 * então o que a tela explica é exatamente o que o servidor executa.
 */
import crypto from 'crypto';
import { generateChunks, normalizeToMarkdown, setSectionProfile } from '../../src/modules/rag/engine/chunkingEngine';
import { parseDocumentToJson } from '../../src/modules/rag/engine/documentParser';
import type { AccessProfile, DocumentSourceType, PipelineConfig } from '../../src/shared/types/domain';
import { embedTexts } from '../ai/cohere';
import { config } from '../config';
import { pool, toVector } from '../db/pool';
import { since } from './search';
import { normalizeText } from '../../src/shared/search/textSearch';
import { metered } from './usage';
import { SAMPLE_DOCUMENTS } from '../../src/modules/rag/data/sampleDocuments';

/** Quantos chunks vão em cada INSERT. */
const INSERT_BATCH = 200;

export interface IngestInput {
  title: string;
  fileName: string;
  sourceType: Exclude<DocumentSourceType, 'pdf-simulado'>;
  rawContent: string;
  defaultProfile: AccessProfile;
  chunkSize: number;
  chunkOverlap: number;
  isSample?: boolean;
}

export interface ChunkingParams {
  chunkSize: number;
  chunkOverlap: number;
  defaultProfile: AccessProfile;
}

/**
 * Texto que vai para o embedding: o título do documento e da seção antes do
 * conteúdo. Dá contexto a chunks curtos ("contextual chunk header").
 */
const embeddingInput = (title: string, heading: string, content: string) => `${title} › ${heading}\n\n${content}`;

function buildChunks(documentId: string, title: string, markdown: string, sourceType: DocumentSourceType, params: ChunkingParams) {
  const pipelineConfig: PipelineConfig = {
    chunkSize: params.chunkSize,
    chunkOverlap: params.chunkOverlap,
    defaultAccessProfile: params.defaultProfile,
    topK: 4,
  };
  return generateChunks(documentId, title, markdown, sourceType, new Date().toISOString(), pipelineConfig);
}

/** Avisa em que etapa a ingestão está; a fila grava e a tela mostra. */
export type OnStage = (stage: 'parse' | 'chunking' | 'embedding' | 'gravacao', note?: string) => Promise<void>;
const silent: OnStage = async () => undefined;

/** Gera os chunks e os embeddings. */
async function writeChunks(
  documentId: string,
  title: string,
  markdown: string,
  sourceType: DocumentSourceType,
  params: ChunkingParams,
  onStage: OnStage
) {
  await onStage('chunking');
  const chunks = buildChunks(documentId, title, markdown, sourceType, params);
  await onStage('embedding', `${chunks.length} chunk(s) para a Cohere.`);
  const embeddings = await embedTexts(
    chunks.map((c) => embeddingInput(title, c.metadata.sectionHeading, c.content)),
    'search_document'
  );
  return { chunks, embeddings };
}

async function insertChunks(
  client: import('pg').PoolClient,
  documentId: string,
  { chunks, embeddings }: Awaited<ReturnType<typeof writeChunks>>
) {
  // Em lotes: um documento de 300 páginas tem uns 2 mil chunks, e um INSERT por chunk seriam 2 mil idas ao banco.
  for (let start = 0; start < chunks.length; start += INSERT_BATCH) {
    const batch = chunks.slice(start, start + INSERT_BATCH);
    const column = <T>(pick: (chunk: (typeof batch)[number], i: number) => T) => batch.map(pick);
    await client.query(
      `INSERT INTO rag.chunks
         (document_id, chunk_index, section_heading, access_profile, content, overlap_chars,
          char_start, char_end, token_estimate, search_text, embedding)
       SELECT $1, t.* FROM unnest($2::int[], $3::text[], $4::text[], $5::text[], $6::int[],
                                  $7::int[], $8::int[], $9::int[], $10::text[], $11::vector[]) AS t`,
      [
        documentId,
        column((c) => c.index),
        column((c) => c.metadata.sectionHeading),
        column((c) => c.metadata.accessProfile),
        column((c) => c.content),
        column((c) => c.metadata.overlapChars),
        column((c) => c.metadata.charStart),
        column((c) => c.metadata.charEnd),
        column((c) => c.metadata.estimatedTokens),
        column((c) => normalizeText(`${c.metadata.sectionHeading} ${c.content}`)),
        column((_, i) => toVector(embeddings[start + i])),
      ]
    );
  }
}

export interface IngestResult {
  id: string;
  created: boolean;
  version: number;
  /** Versões anteriores do mesmo arquivo que saíram da consulta. */
  replaced: number;
  /** O que aconteceu na ingestão (só quando o documento é novo). */
  stats?: IngestStats;
}

export interface IngestStats {
  characters: number;
  sections: number;
  chunks: number;
  parseMs: number;
  embeddingMs: number;
  storeMs: number;
}

export async function ingestDocument(input: IngestInput, onStage: OnStage = silent): Promise<IngestResult> {
  if (!pool) throw new Error('Banco não configurado.');
  const contentHash = crypto.createHash('sha256').update(input.rawContent).digest('hex');

  const existing = await pool.query<{ id: string; version: number }>(
    'SELECT id, version FROM rag.documents WHERE content_hash = $1',
    [contentHash]
  );
  if (existing.rows[0]) return { id: existing.rows[0].id, created: false, version: existing.rows[0].version, replaced: 0 };

  const id = crypto.randomUUID();
  await onStage('parse');
  let t = performance.now();
  const markdown = normalizeToMarkdown(input.rawContent, input.title, input.sourceType);
  const sizeBytes = Buffer.byteLength(input.rawContent);
  const parsedJson = parseDocumentToJson(
    {
      id,
      title: input.title,
      fileName: input.fileName,
      sourceType: input.sourceType,
      sizeBytes,
      uploadedAt: new Date().toISOString(),
      markdownContent: markdown,
    },
    input.defaultProfile
  );
  // As chamadas à Cohere acontecem antes de abrir a transação, para não segurar conexão.
  const parseMs = since(t);
  t = performance.now();
  const generated = await writeChunks(id, input.title, markdown, input.sourceType, input, onStage);
  const embeddingMs = since(t);

  await onStage('gravacao');
  t = performance.now();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Mesmo nome de arquivo = nova versão: ela entra na consulta e as anteriores saem.
    const previous = await client.query<{ version: number }>(
      'SELECT version FROM rag.documents WHERE lower(file_name) = lower($1) FOR UPDATE',
      [input.fileName]
    );
    const version = Math.max(0, ...previous.rows.map((r) => r.version)) + 1;
    const replaced = await client.query(
      'UPDATE rag.documents SET active = false, updated_at = now() WHERE lower(file_name) = lower($1) AND active',
      [input.fileName]
    );
    await client.query(
      `INSERT INTO rag.documents
         (id, title, file_name, source_type, content_hash, size_bytes, raw_content, parsed_markdown,
          parsed_json, default_access_profile, chunk_size, chunk_overlap, embedding_model, is_sample, version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        id,
        input.title,
        input.fileName,
        input.sourceType,
        contentHash,
        sizeBytes,
        input.rawContent,
        markdown,
        JSON.stringify(parsedJson),
        input.defaultProfile,
        input.chunkSize,
        input.chunkOverlap,
        config.cohereEmbedModel,
        Boolean(input.isSample),
        version,
      ]
    );
    await insertChunks(client, id, generated);
    await client.query('COMMIT');
    const stats: IngestStats = {
      characters: input.rawContent.length,
      sections: parsedJson.secoes.length,
      chunks: generated.chunks.length,
      parseMs,
      embeddingMs,
      storeMs: since(t),
    };
    return { id, created: true, version, replaced: replaced.rowCount ?? 0, stats };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export const sampleInputs = (): IngestInput[] =>
  SAMPLE_DOCUMENTS.map((sample) => ({
    title: sample.title,
    fileName: sample.fileName,
    sourceType: sample.sourceType === 'pdf-simulado' ? 'txt' : sample.sourceType,
    rawContent: sample.rawContent,
    defaultProfile: 'Público Interno',
    chunkSize: 650,
    chunkOverlap: 100,
    isSample: true,
  }));

/** Indexa os documentos de exemplo sem passar pela fila (evals do CI). Os que já estão na base ficam como estão. */
export async function ingestSamples(): Promise<string[]> {
  const ids: string[] = [];
  for (const input of sampleInputs()) {
    const result = await metered({ operation: 'ingest', source: 'pipeline' }, () => ingestDocument(input));
    ids.push(result.id);
  }
  return ids;
}

/** Muda quem vê uma seção do documento, sem refazer os embeddings. Devolve quantos chunks mudaram, ou null se a seção não existe. */
export async function setSectionAccess(documentId: string, section: string, profile: AccessProfile): Promise<number | null> {
  if (!pool) throw new Error('Banco não configurado.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM rag.documents WHERE id = $1 FOR UPDATE', [documentId]);
    const doc = rows[0];
    const changed = doc
      ? await client.query('UPDATE rag.chunks SET access_profile = $3 WHERE document_id = $1 AND section_heading = $2', [documentId, section, profile])
      : null;
    if (!changed?.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }
    const markdown = setSectionProfile(doc.parsed_markdown, section, profile, doc.default_access_profile);
    const parsedJson = parseDocumentToJson(
      {
        id: documentId,
        title: doc.title,
        fileName: doc.file_name,
        sourceType: doc.source_type,
        sizeBytes: doc.size_bytes,
        uploadedAt: new Date(doc.created_at).toISOString(),
        markdownContent: markdown,
      },
      doc.default_access_profile
    );
    await client.query('UPDATE rag.documents SET parsed_markdown = $2, parsed_json = $3, updated_at = now() WHERE id = $1', [
      documentId,
      markdown,
      JSON.stringify(parsedJson),
    ]);
    await client.query('COMMIT');
    return changed.rowCount;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Refaz o chunking e os embeddings de um documento. Devolve quantos chunks ficaram, ou null se ele não existe mais. */
export async function reindexDocument(documentId: string, params: ChunkingParams, onStage: OnStage = silent): Promise<number | null> {
  if (!pool) throw new Error('Banco não configurado.');
  const { rows } = await pool.query<{ title: string; parsed_markdown: string; source_type: DocumentSourceType }>(
    'SELECT title, parsed_markdown, source_type FROM rag.documents WHERE id = $1',
    [documentId]
  );
  const doc = rows[0];
  if (!doc) return null;

  const generated = await writeChunks(documentId, doc.title, doc.parsed_markdown, doc.source_type, params, onStage);
  await onStage('gravacao');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Se a permissão de uma seção mudou enquanto os embeddings eram gerados, refaz com a nova.
    const now = await client.query<{ parsed_markdown: string }>('SELECT parsed_markdown FROM rag.documents WHERE id = $1 FOR UPDATE', [documentId]);
    if (now.rows[0]?.parsed_markdown !== doc.parsed_markdown) throw new Error('O documento mudou durante a reindexação.');
    await client.query('DELETE FROM rag.chunks WHERE document_id = $1', [documentId]);
    await insertChunks(client, documentId, generated);
    await client.query(
      `UPDATE rag.documents
          SET chunk_size = $2, chunk_overlap = $3, default_access_profile = $4, embedding_model = $5, updated_at = now()
        WHERE id = $1`,
      [documentId, params.chunkSize, params.chunkOverlap, params.defaultProfile, config.cohereEmbedModel]
    );
    await client.query('COMMIT');
    return generated.chunks.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
