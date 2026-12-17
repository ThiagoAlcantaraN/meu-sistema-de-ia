-- ============================================================================
-- 002 · Evals da pipeline de RAG
--
-- rag.eval_cases    conjunto de avaliação (golden set): pergunta, perfil e o
--                   trecho de evidência que a busca precisa trazer (ou, nos
--                   casos de acesso restrito, NÃO pode trazer)
-- rag.eval_runs     cada rodada: configuração da pipeline naquele momento,
--                   versão do código e métricas por etapa
-- rag.eval_results  o resultado de cada caso em cada rodada
-- ============================================================================

CREATE TABLE rag.eval_cases (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question          text        NOT NULL UNIQUE,
  access_profile    text        NOT NULL,
  -- Trecho literal que identifica o chunk certo. Não depende do id do chunk,
  -- então o caso continua válido depois de reindexar com outro tamanho.
  expected_evidence text        NOT NULL,
  -- relevant: a evidência tem que aparecer; restricted: o perfil não pode vê-la.
  kind              text        NOT NULL CHECK (kind IN ('relevant', 'restricted')),
  is_sample         boolean     NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE rag.eval_runs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label        text        NOT NULL,
  status       text        NOT NULL CHECK (status IN ('running', 'done', 'failed')),
  progress     integer     NOT NULL DEFAULT 0,
  total        integer     NOT NULL DEFAULT 0,
  error        text,
  -- Commit do código que rodou a avaliação (a "release").
  build_commit text        NOT NULL,
  -- Modelos, parâmetros e documentos indexados no momento da rodada.
  config       jsonb       NOT NULL,
  -- Métricas por etapa: { lexical: {...}, semantic: {...}, hybrid: {...}, reranked: {...}, access: {...} }
  metrics      jsonb,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz
);

CREATE INDEX eval_runs_started_at ON rag.eval_runs (started_at DESC);

CREATE TABLE rag.eval_results (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id         uuid        NOT NULL REFERENCES rag.eval_runs (id) ON DELETE CASCADE,
  case_id        uuid        REFERENCES rag.eval_cases (id) ON DELETE SET NULL,
  -- Cópia da pergunta: o histórico continua legível se o caso for apagado.
  question       text        NOT NULL,
  kind           text        NOT NULL,
  access_profile text        NOT NULL,
  -- Posição do primeiro chunk com a evidência em cada etapa (null = não achou).
  ranks          jsonb       NOT NULL,
  -- Casos restritos: true se a evidência vazou para o perfil.
  leaked         boolean     NOT NULL DEFAULT false,
  latency_ms     jsonb       NOT NULL
);

CREATE INDEX eval_results_run_id ON rag.eval_results (run_id);
