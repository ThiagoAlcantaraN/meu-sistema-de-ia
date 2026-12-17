/**
 * Ingestão de um documento na base vetorial:
 * parse (Markdown e JSON) → chunking com overlap → embeddings (Cohere) → Postgres.
 *
 * O parse e o chunking usam o mesmo código do front-end (src/modules/rag/engine),
 * então o que a tela explica é exatamente o que o servidor executa.
 */
import crypto from 'crypto';
import { generateChunks, normalizeToMarkdown } from '../../src/modules/rag/engine/chunkingEngine';
import { parseDocumentToJson } from '../../src/modules/rag/engine/documentParser';
import type { AccessProfile, DocumentSourceType, PipelineConfig } from '../../src/shared/types/domain';
import { embedTexts } from '../ai/cohere';
import { config } from '../config';
import { pool, toVector } from '../db/pool';
import { normalizeText } from './textSearch';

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

/** Gera os chunks e embeddings e grava, substituindo os chunks atuais do documento. */
async function writeChunks(
  documentId: string,
  title: string,
  markdown: string,
  sourceType: DocumentSourceType,
  params: ChunkingParams
) {
  const chunks = buildChunks(documentId, title, markdown, sourceType, params);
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
  for (const [i, chunk] of chunks.entries()) {
    await client.query(
      `INSERT INTO rag.chunks
         (document_id, chunk_index, section_heading, access_profile, content, overlap_chars,
          char_start, char_end, token_estimate, search_text, embedding)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        documentId,
        chunk.index,
        chunk.metadata.sectionHeading,
        chunk.metadata.accessProfile,
        chunk.content,
        chunk.metadata.overlapChars,
        chunk.metadata.charStart,
        chunk.metadata.charEnd,
        chunk.metadata.estimatedTokens,
        normalizeText(`${chunk.metadata.sectionHeading} ${chunk.content}`),
        toVector(embeddings[i]),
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
}

export async function ingestDocument(input: IngestInput): Promise<IngestResult> {
  if (!pool) throw new Error('Banco não configurado.');
  const contentHash = crypto.createHash('sha256').update(input.rawContent).digest('hex');

  const existing = await pool.query<{ id: string; version: number }>(
    'SELECT id, version FROM rag.documents WHERE content_hash = $1',
    [contentHash]
  );
  if (existing.rows[0]) return { id: existing.rows[0].id, created: false, version: existing.rows[0].version, replaced: 0 };

  const id = crypto.randomUUID();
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
  const generated = await writeChunks(id, input.title, markdown, input.sourceType, input);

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
    return { id, created: true, version, replaced: replaced.rowCount ?? 0 };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** Refaz o chunking e os embeddings de um documento com novos parâmetros. */
export async function reindexDocument(documentId: string, params: ChunkingParams): Promise<boolean> {
  if (!pool) throw new Error('Banco não configurado.');
  const { rows } = await pool.query<{ title: string; parsed_markdown: string; source_type: DocumentSourceType }>(
    'SELECT title, parsed_markdown, source_type FROM rag.documents WHERE id = $1',
    [documentId]
  );
  const doc = rows[0];
  if (!doc) return false;

  const generated = await writeChunks(documentId, doc.title, doc.parsed_markdown, doc.source_type, params);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM rag.chunks WHERE document_id = $1', [documentId]);
    await insertChunks(client, documentId, generated);
    await client.query(
      `UPDATE rag.documents
          SET chunk_size = $2, chunk_overlap = $3, default_access_profile = $4, embedding_model = $5, updated_at = now()
        WHERE id = $1`,
      [documentId, params.chunkSize, params.chunkOverlap, params.defaultProfile, config.cohereEmbedModel]
    );
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
