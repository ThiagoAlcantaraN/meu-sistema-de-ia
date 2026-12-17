-- ============================================================================
-- 001 · Schema do RAG
--
-- rag.documents  documento recebido, com o resultado do parse (Markdown e JSON)
-- rag.chunks     trechos do documento, com o embedding (pgvector) e o índice
--                de texto para a busca lexical
-- rag.queries    cada busca feita: resultado de cada etapa, modelos e tempos
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS rag;

CREATE TABLE rag.documents (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title                  text        NOT NULL,
  file_name              text        NOT NULL,
  source_type            text        NOT NULL CHECK (source_type IN ('md', 'txt', 'csv', 'json', 'pdf')),
  -- SHA-256 do conteúdo bruto: o mesmo arquivo não é indexado duas vezes.
  content_hash           text        NOT NULL UNIQUE,
  size_bytes             integer     NOT NULL,
  raw_content            text        NOT NULL,
  parsed_markdown        text        NOT NULL,
  parsed_json            jsonb       NOT NULL,
  default_access_profile text        NOT NULL,
  -- Parâmetros com que os chunks atuais foram gerados.
  chunk_size             integer     NOT NULL,
  chunk_overlap          integer     NOT NULL,
  embedding_model        text        NOT NULL,
  is_sample              boolean     NOT NULL DEFAULT false,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE rag.chunks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id     uuid        NOT NULL REFERENCES rag.documents (id) ON DELETE CASCADE,
  chunk_index     integer     NOT NULL,
  section_heading text        NOT NULL,
  access_profile  text        NOT NULL,
  content         text        NOT NULL,
  -- Quantos caracteres do início repetem o fim do chunk anterior (overlap).
  overlap_chars   integer     NOT NULL DEFAULT 0,
  char_start      integer     NOT NULL,
  char_end        integer     NOT NULL,
  token_estimate  integer     NOT NULL,
  -- Texto sem acentos e em minúsculas (título + conteúdo), base da busca lexical.
  search_text     text        NOT NULL,
  -- Índice de texto em português (stemming e stop words), gerado pelo banco.
  tsv             tsvector    GENERATED ALWAYS AS (to_tsvector('portuguese', search_text)) STORED,
  -- Embedding do conteúdo (Cohere embed-v4.0, 1024 dimensões).
  embedding       vector(1024) NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, chunk_index)
);

-- Busca por embeddings: índice HNSW com distância de cosseno.
CREATE INDEX chunks_embedding_hnsw ON rag.chunks USING hnsw (embedding vector_cosine_ops);
-- Busca lexical: índice invertido sobre o tsvector.
CREATE INDEX chunks_tsv_gin ON rag.chunks USING gin (tsv);
CREATE INDEX chunks_document_id ON rag.chunks (document_id);

CREATE TABLE rag.queries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id     uuid        REFERENCES rag.documents (id) ON DELETE SET NULL,
  query           text        NOT NULL,
  access_profile  text        NOT NULL,
  -- Resultado de cada etapa: [{ chunkId, rank, score }]
  lexical         jsonb       NOT NULL,
  semantic        jsonb       NOT NULL,
  fused           jsonb       NOT NULL,
  reranked        jsonb       NOT NULL,
  embedding_model text        NOT NULL,
  rerank_model    text        NOT NULL,
  -- Tempo de cada etapa em milissegundos.
  timings_ms      jsonb       NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX queries_created_at ON rag.queries (created_at DESC);
