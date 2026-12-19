-- ============================================================================
-- 012 · Cache semântico de respostas
--
-- rag.answer_cache  uma linha por resposta aprovada na verificação. Só vale para
--                   o mesmo perfil de acesso e a mesma impressão digital da base
--                   (chunks ativos + modelos + versão da pipeline).
-- chunk_ids         fontes da resposta, na ordem das citações. O texto delas não
--                   é copiado: é relido de rag.chunks na hora de entregar, e se
--                   algum trecho não existir mais a resposta não é usada.
-- rag.ask_runs.cache  o que o cache decidiu em cada pergunta (para o rastro).
--
-- Sem índice HNSW de propósito: o filtro por base e perfil já reduz a poucas
-- linhas, e aí a comparação exata é rápida e não perde vizinho.
-- ============================================================================

CREATE TABLE rag.answer_cache (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  base_fingerprint    text         NOT NULL,
  access_profile      text         NOT NULL,
  question            text         NOT NULL,
  -- Pergunta em minúsculas e sem espaços sobrando, para o acerto exato.
  question_key        text         NOT NULL,
  question_embedding  vector(1024) NOT NULL,
  answer              text         NOT NULL,
  answer_model        text         NOT NULL,
  chunk_ids           uuid[]       NOT NULL,
  -- { scores, checks, claims, faithfulness, documentCount, blockedByAccess }
  result              jsonb        NOT NULL,
  -- Quanto custou e demorou gerar: é o que cada acerto evita.
  generation_cost_usd double precision NOT NULL,
  generation_ms       integer      NOT NULL,
  hits                integer      NOT NULL DEFAULT 0,
  last_hit_at         timestamptz,
  created_at          timestamptz  NOT NULL DEFAULT now(),
  expires_at          timestamptz  NOT NULL,
  UNIQUE (base_fingerprint, access_profile, question_key)
);

CREATE INDEX answer_cache_expires_at_idx ON rag.answer_cache (expires_at);

ALTER TABLE rag.ask_runs ADD COLUMN cache jsonb;
