/**
 * Busca híbrida + reranking, com o filtro de acesso aplicado no próprio SQL.
 *
 * 1. Embedding da pergunta (Cohere, input_type search_query).
 * 2. Uma única consulta no Postgres com duas buscas:
 *    - lexical: full-text search em português (tsvector + ts_rank_cd);
 *    - semântica: distância de cosseno no pgvector (índice HNSW);
 *    e a fusão das duas por Reciprocal Rank Fusion.
 * 3. Reranking dos candidatos fundidos com o Cohere Rerank.
 * 4. Registro de tudo em rag.queries.
 */
import { RBAC_PERMISSIONS } from '../../src/shared/rbac/accessControl';
import type { AccessProfile } from '../../src/shared/types/domain';
import { embedTexts, rerank } from '../ai/cohere';
import { config } from '../config';
import { pool, toVector } from '../db/pool';
import { queryTerms, toOrTsQuery } from './textSearch';

/** Constante do RRF (valor usual na literatura e nos bancos que implementam RRF). */
export const RRF_K = 60;
/** Quantos resultados cada busca traz antes da fusão. */
export const CANDIDATES_PER_SEARCH = 20;
/** Quantos candidatos fundidos vão para o reranker. */
export const RERANK_CANDIDATES = 10;

/** A consulta da busca híbrida. Fica exportada para a tela mostrar o SQL que roda. */
export const HYBRID_SEARCH_SQL = `
WITH allowed AS (
  SELECT c.*
    FROM rag.chunks c
    JOIN rag.documents d ON d.id = c.document_id
   WHERE c.access_profile = ANY($3::text[])                -- filtro de acesso (RBAC)
     AND (($4::uuid IS NULL AND d.active)                  -- só os marcados para consulta
          OR c.document_id = $4::uuid)                     -- ou um documento escolhido
),
lexical AS (                                               -- busca por palavras
  SELECT id,
         ts_rank_cd(tsv, to_tsquery('portuguese', $2)) AS score,
         row_number() OVER (ORDER BY ts_rank_cd(tsv, to_tsquery('portuguese', $2)) DESC) AS rank
    FROM allowed
   WHERE $2 <> '' AND tsv @@ to_tsquery('portuguese', $2)
   ORDER BY score DESC
   LIMIT $5
),
semantic AS (                                              -- busca por embeddings
  SELECT id,
         1 - (embedding <=> $1::vector) AS score,
         row_number() OVER (ORDER BY embedding <=> $1::vector) AS rank
    FROM allowed
   ORDER BY embedding <=> $1::vector
   LIMIT $5
)
SELECT c.id, c.document_id, c.chunk_index, c.section_heading, c.access_profile, c.content,
       l.rank AS lexical_rank, l.score AS lexical_score,
       s.rank AS semantic_rank, s.score AS semantic_score,
       COALESCE(1.0 / (${RRF_K} + l.rank), 0) + COALESCE(1.0 / (${RRF_K} + s.rank), 0) AS rrf_score
  FROM lexical l
  FULL OUTER JOIN semantic s ON s.id = l.id
  JOIN rag.chunks c ON c.id = COALESCE(l.id, s.id)
 ORDER BY rrf_score DESC`.trim();

export interface SearchHit {
  chunkId: string;
  documentId: string;
  chunkIndex: number;
  sectionHeading: string;
  accessProfile: string;
  content: string;
  lexical: { rank: number; score: number } | null;
  semantic: { rank: number; score: number } | null;
  rrfScore: number;
  fusedRank: number;
}

export interface RerankedHit {
  chunkId: string;
  rank: number;
  previousRank: number;
  score: number;
}

export interface SearchResponse {
  queryId: string;
  query: string;
  accessProfile: AccessProfile;
  terms: string[];
  tsquery: string;
  blockedByAccess: number;
  searchable: number;
  hits: SearchHit[];
  reranked: RerankedHit[];
  embeddingModel: string;
  rerankModel: string;
  timingsMs: { embedding: number; hybridSql: number; rerank: number; total: number };
}

export const since = (start: number) => Math.round(performance.now() - start);

/** Roda a consulta híbrida e devolve os candidatos já na ordem da fusão. */
export async function runHybridQuery(params: {
  queryVector: number[];
  tsquery: string;
  allowedProfiles: string[];
  documentId: string | null;
}): Promise<SearchHit[]> {
  const { rows } = await pool!.query(HYBRID_SEARCH_SQL, [
    toVector(params.queryVector),
    params.tsquery,
    params.allowedProfiles,
    params.documentId,
    CANDIDATES_PER_SEARCH,
  ]);
  return rows.map((r, i) => ({
    chunkId: r.id,
    documentId: r.document_id,
    chunkIndex: r.chunk_index,
    sectionHeading: r.section_heading,
    accessProfile: r.access_profile,
    content: r.content,
    lexical: r.lexical_rank ? { rank: Number(r.lexical_rank), score: Number(r.lexical_score) } : null,
    semantic: r.semantic_rank ? { rank: Number(r.semantic_rank), score: Number(r.semantic_score) } : null,
    rrfScore: Number(r.rrf_score),
    fusedRank: i + 1,
  }));
}

/** Reordena os primeiros candidatos da fusão com o Cohere Rerank. */
export async function rerankHits(query: string, hits: SearchHit[], topN: number): Promise<RerankedHit[]> {
  const candidates = hits.slice(0, RERANK_CANDIDATES);
  if (candidates.length === 0) return [];
  const results = await rerank(
    query,
    candidates.map((h) => `${h.sectionHeading}\n${h.content}`),
    Math.min(topN, candidates.length)
  );
  return results.map((r, i) => ({ chunkId: candidates[r.index].chunkId, rank: i + 1, previousRank: r.index + 1, score: r.score }));
}

export async function hybridSearch(params: {
  query: string;
  accessProfile: AccessProfile;
  documentId: string | null;
  topN: number;
}): Promise<SearchResponse> {
  if (!pool) throw new Error('Banco não configurado.');
  const started = performance.now();
  const allowedProfiles = RBAC_PERMISSIONS[params.accessProfile] ?? ['Público Interno'];
  const terms = queryTerms(params.query);
  const tsquery = toOrTsQuery(terms);

  let t = performance.now();
  const [queryVector] = await embedTexts([params.query], 'search_query');
  const embeddingMs = since(t);

  t = performance.now();
  const hits = await runHybridQuery({ queryVector, tsquery, allowedProfiles, documentId: params.documentId });
  const counts = await pool.query<{ total: string; allowed: string }>(
    `SELECT count(*) AS total, count(*) FILTER (WHERE c.access_profile = ANY($1::text[])) AS allowed
       FROM rag.chunks c JOIN rag.documents d ON d.id = c.document_id
      WHERE ($2::uuid IS NULL AND d.active) OR c.document_id = $2::uuid`,
    [allowedProfiles, params.documentId]
  );
  const hybridMs = since(t);


  t = performance.now();
  const reranked = await rerankHits(params.query, hits, params.topN);
  const rerankMs = since(t);

  const timingsMs = { embedding: embeddingMs, hybridSql: hybridMs, rerank: rerankMs, total: since(started) };
  const total = Number(counts.rows[0]?.total ?? 0);
  const searchable = Number(counts.rows[0]?.allowed ?? 0);

  const pick = (key: 'lexical' | 'semantic') =>
    hits.filter((h) => h[key]).map((h) => ({ chunkId: h.chunkId, ...h[key]! })).sort((a, b) => a.rank - b.rank);
  const log = await pool.query<{ id: string }>(
    `INSERT INTO rag.queries
       (document_id, query, access_profile, lexical, semantic, fused, reranked, embedding_model, rerank_model, timings_ms)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [
      params.documentId,
      params.query,
      params.accessProfile,
      JSON.stringify(pick('lexical')),
      JSON.stringify(pick('semantic')),
      JSON.stringify(hits.map((h) => ({ chunkId: h.chunkId, rank: h.fusedRank, score: h.rrfScore }))),
      JSON.stringify(reranked),
      config.cohereEmbedModel,
      config.cohereRerankModel,
      JSON.stringify(timingsMs),
    ]
  );

  return {
    queryId: log.rows[0].id,
    query: params.query,
    accessProfile: params.accessProfile,
    terms,
    tsquery,
    blockedByAccess: total - searchable,
    searchable,
    hits,
    reranked,
    embeddingModel: config.cohereEmbedModel,
    rerankModel: config.cohereRerankModel,
    timingsMs,
  };
}
