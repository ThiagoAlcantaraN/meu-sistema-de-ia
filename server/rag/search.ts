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
import { traceRetrieval } from '../observability/tracing';
import { queryTerms, toOrTsQuery } from '../../src/shared/search/textSearch';

/** Constante do RRF (valor usual na literatura e nos bancos que implementam RRF). */
export const RRF_K = 60;
/** Quantos resultados cada busca traz antes da fusão. */
export const CANDIDATES_PER_SEARCH = 20;
/**
 * Quantos candidatos fundidos vão para o reranker: todos. Com só 10, as linhas parecidas de uma
 * tabela ocupavam todas as vagas e deixavam de fora o texto que respondia. A Cohere cobra por
 * busca (até 100 trechos), então avaliar todos custa o mesmo.
 */
export const RERANK_CANDIDATES = CANDIDATES_PER_SEARCH * 2;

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
SELECT c.id, c.document_id, doc.title AS document_title, c.chunk_index, c.section_heading, c.access_profile, c.content,
       l.rank AS lexical_rank, l.score AS lexical_score,
       s.rank AS semantic_rank, s.score AS semantic_score,
       COALESCE(1.0 / (${RRF_K} + l.rank), 0) + COALESCE(1.0 / (${RRF_K} + s.rank), 0) AS rrf_score
  FROM lexical l
  FULL OUTER JOIN semantic s ON s.id = l.id
  JOIN rag.chunks c ON c.id = COALESCE(l.id, s.id)
  JOIN rag.documents doc ON doc.id = c.document_id
 ORDER BY rrf_score DESC`.trim();

export interface SearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  sectionHeading: string;
  accessProfile: string;
  content: string;
  lexical: { rank: number; score: number } | null;
  semantic: { rank: number; score: number } | null;
  rrfScore: number;
  fusedRank: number;
  /** Termos da pergunta que o chunk contém (pelo stemming do Postgres). Só nos candidatos do rerank. */
  matchedTerms?: string[];
}

export interface RerankedHit {
  chunkId: string;
  rank: number;
  previousRank: number;
  score: number;
}

export type QuerySource = 'pipeline' | 'chat' | 'guardrails' | 'entendimento' | 'respostas';

export interface SearchResponse {
  queryId: string;
  createdAt: string;
  /** null nas consultas gravadas antes de o registro guardar a origem. */
  source: QuerySource | null;
  query: string;
  accessProfile: AccessProfile;
  terms: string[];
  tsquery: string;
  /** null em consultas gravadas antes de o registro guardar esses números. */
  blockedByAccess: number | null;
  searchable: number | null;
  hits: SearchHit[];
  /** Os candidatos reavaliados pelo rerank, na ordem nova. Os topN primeiros vão para o prompt. */
  reranked: RerankedHit[];
  topN: number;
  /** Primeiros números do embedding da pergunta (null nas buscas gravadas antes de guardar o vetor). */
  queryEmbeddingPreview: number[] | null;
  embeddingDimensions: number;
  embeddingModel: string;
  rerankModel: string;
  timingsMs: { embedding: number; hybridSql: number; rerank: number; total: number };
}

/** Quantos números do embedding da pergunta a tela mostra. */
const EMBEDDING_PREVIEW = 8;

/**
 * Marca em cada candidato quais termos da pergunta ele contém, com o mesmo
 * dicionário 'portuguese' da busca (prazo e prazos contam como o mesmo termo).
 */
async function addMatchedTerms(hits: SearchHit[], terms: string[]) {
  if (hits.length === 0 || terms.length === 0) {
    for (const h of hits) h.matchedTerms = [];
    return;
  }
  const { rows } = await pool!.query<{ id: string; matched: string[] }>(
    `SELECT c.id,
            array(SELECT t FROM unnest($2::text[]) AS t
                   WHERE numnode(to_tsquery('portuguese', t)) > 0
                     AND c.tsv @@ to_tsquery('portuguese', t)) AS matched
       FROM rag.chunks c
      WHERE c.id = ANY($1::uuid[])`,
    [hits.map((h) => h.chunkId), terms]
  );
  const byId = new Map(rows.map((r) => [r.id, r.matched]));
  for (const h of hits) h.matchedTerms = byId.get(h.chunkId) ?? [];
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
    documentTitle: r.document_title,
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
  source?: QuerySource;
  /** Embedding da pergunta já calculado (pelo cache), para não pagar duas vezes. */
  queryVector?: number[];
}): Promise<SearchResponse> {
  if (!pool) throw new Error('Banco não configurado.');
  const started = performance.now();
  const allowedProfiles = RBAC_PERMISSIONS[params.accessProfile] ?? ['Público Interno'];
  const terms = queryTerms(params.query);
  const tsquery = toOrTsQuery(terms);

  let t = performance.now();
  const queryVector = params.queryVector ?? (await embedTexts([params.query], 'search_query'))[0];
  const embeddingMs = since(t);

  t = performance.now();
  const hits = await traceRetrieval(() => runHybridQuery({ queryVector, tsquery, allowedProfiles, documentId: params.documentId }));
  const counts = await pool.query<{ total: string; allowed: string }>(
    `SELECT count(*) AS total, count(*) FILTER (WHERE c.access_profile = ANY($1::text[])) AS allowed
       FROM rag.chunks c JOIN rag.documents d ON d.id = c.document_id
      WHERE ($2::uuid IS NULL AND d.active) OR c.document_id = $2::uuid`,
    [allowedProfiles, params.documentId]
  );
  const hybridMs = since(t);
  await addMatchedTerms(hits.slice(0, RERANK_CANDIDATES), terms);


  t = performance.now();
  // O rerank reavalia todos os candidatos (o custo da Cohere é por busca, não por trecho);
  // os topN primeiros seguem para o prompt.
  const reranked = await rerankHits(params.query, hits, RERANK_CANDIDATES);
  const rerankMs = since(t);

  const timingsMs = { embedding: embeddingMs, hybridSql: hybridMs, rerank: rerankMs, total: since(started) };
  const total = Number(counts.rows[0]?.total ?? 0);
  const searchable = Number(counts.rows[0]?.allowed ?? 0);

  const pick = (key: 'lexical' | 'semantic') =>
    hits.filter((h) => h[key]).map((h) => ({ chunkId: h.chunkId, ...h[key]! })).sort((a, b) => a.rank - b.rank);
  const log = await pool.query<{ id: string; created_at: Date }>(
    `INSERT INTO rag.queries
       (document_id, query, access_profile, lexical, semantic, fused, reranked, embedding_model, rerank_model, timings_ms,
        source, searchable, blocked_by_access, top_n, query_embedding)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id, created_at`,
    [
      params.documentId,
      params.query,
      params.accessProfile,
      JSON.stringify(pick('lexical')),
      JSON.stringify(pick('semantic')),
      JSON.stringify(
        hits.map((h) => ({
          chunkId: h.chunkId,
          rank: h.fusedRank,
          score: h.rrfScore,
          // Retrato do candidato: o rastro continua legível se o documento for removido.
          documentTitle: h.documentTitle,
          sectionHeading: h.sectionHeading,
          chunkIndex: h.chunkIndex,
          excerpt: h.content.slice(0, 280),
          matchedTerms: h.matchedTerms,
        }))
      ),
      JSON.stringify(reranked),
      config.cohereEmbedModel,
      config.cohereRerankModel,
      JSON.stringify(timingsMs),
      params.source ?? 'pipeline',
      searchable,
      total - searchable,
      params.topN,
      toVector(queryVector),
    ]
  );

  return {
    queryId: log.rows[0].id,
    createdAt: log.rows[0].created_at.toISOString(),
    source: params.source ?? 'pipeline',
    query: params.query,
    accessProfile: params.accessProfile,
    terms,
    tsquery,
    blockedByAccess: total - searchable,
    searchable,
    hits,
    reranked,
    topN: params.topN,
    queryEmbeddingPreview: queryVector.slice(0, EMBEDDING_PREVIEW),
    embeddingDimensions: queryVector.length,
    embeddingModel: config.cohereEmbedModel,
    rerankModel: config.cohereRerankModel,
    timingsMs,
  };
}

// ---------------------------------------------------------------------------
// Registro de consultas (rag.queries)
// ---------------------------------------------------------------------------

export interface QuerySummary {
  id: string;
  createdAt: string;
  /** null nas consultas gravadas antes de o registro guardar a origem. */
  source: QuerySource | null;
  query: string;
  accessProfile: AccessProfile;
  candidates: number;
}

/** As últimas consultas gravadas, da mais nova para a mais antiga. */
export async function listQueries(limit: number): Promise<QuerySummary[]> {
  const { rows } = await pool!.query(
    `SELECT id, created_at, source, query, access_profile, jsonb_array_length(fused) AS candidates
       FROM rag.queries ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at.toISOString(),
    source: r.source,
    query: r.query,
    accessProfile: r.access_profile,
    candidates: Number(r.candidates),
  }));
}

type Ranked = {
  chunkId: string;
  rank: number;
  score: number;
  documentTitle?: string;
  sectionHeading?: string;
  chunkIndex?: number;
  excerpt?: string;
  matchedTerms?: string[];
};

/**
 * Remonta uma consulta gravada no mesmo formato da resposta da busca, juntando
 * as listas de cada etapa com o conteúdo atual dos chunks. Chunks de documentos
 * já removidos aparecem como removidos.
 */
export async function loadStoredQuery(id: string): Promise<SearchResponse | null> {
  const { rows } = await pool!.query(
    `SELECT *, (SELECT array_agg(x) FROM (SELECT unnest(query_embedding::real[]) AS x LIMIT ${EMBEDDING_PREVIEW}) p) AS preview,
            vector_dims(query_embedding) AS dims
       FROM rag.queries WHERE id = $1`,
    [id]
  );
  const q = rows[0];
  if (!q) return null;
  const fused = q.fused as Ranked[];
  const lexical = new Map((q.lexical as Ranked[]).map((r) => [r.chunkId, r]));
  const semantic = new Map((q.semantic as Ranked[]).map((r) => [r.chunkId, r]));
  const chunks = await pool!.query(
    `SELECT c.id, c.document_id, d.title, c.chunk_index, c.section_heading, c.access_profile, c.content
       FROM rag.chunks c JOIN rag.documents d ON d.id = c.document_id
      WHERE c.id = ANY($1::uuid[])`,
    [fused.map((f) => f.chunkId)]
  );
  const byId = new Map(chunks.rows.map((c) => [c.id, c]));
  const hits: SearchHit[] = fused.map((f) => {
    const c = byId.get(f.chunkId);
    const lx = lexical.get(f.chunkId);
    const sm = semantic.get(f.chunkId);
    return {
      chunkId: f.chunkId,
      documentId: c?.document_id ?? '',
      documentTitle: c?.title ?? f.documentTitle ?? 'Documento removido',
      chunkIndex: c?.chunk_index ?? f.chunkIndex ?? -1,
      sectionHeading: c?.section_heading ?? f.sectionHeading ?? '(chunk removido do banco)',
      accessProfile: c?.access_profile ?? '',
      content: c?.content ?? f.excerpt ?? '',
      matchedTerms: f.matchedTerms,
      lexical: lx ? { rank: lx.rank, score: lx.score } : null,
      semantic: sm ? { rank: sm.rank, score: sm.score } : null,
      rrfScore: f.score,
      fusedRank: f.rank,
    };
  });
  const terms = queryTerms(q.query);
  return {
    queryId: q.id,
    createdAt: q.created_at.toISOString(),
    source: q.source,
    query: q.query,
    accessProfile: q.access_profile,
    terms,
    tsquery: toOrTsQuery(terms),
    blockedByAccess: q.blocked_by_access,
    searchable: q.searchable,
    hits,
    reranked: q.reranked as RerankedHit[],
    topN: q.top_n ?? (q.reranked as RerankedHit[]).length,
    queryEmbeddingPreview: q.preview ? (q.preview as number[]).map(Number) : null,
    embeddingDimensions: q.dims ?? 1024,
    embeddingModel: q.embedding_model,
    rerankModel: q.rerank_model,
    timingsMs: q.timings_ms,
  };
}
