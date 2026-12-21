-- Cada análise de documento e rodada de avaliação feita pelo site (server/rag/quota.ts).
-- O visitante fica só como HMAC do IP; o dono, pelo login.
CREATE TABLE IF NOT EXISTS rag.quota_uses (
  id         bigserial PRIMARY KEY,
  kind       text NOT NULL CHECK (kind IN ('document', 'evals')),
  owner      boolean NOT NULL,
  visitor    text,
  day        date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quota_uses_day ON rag.quota_uses (kind, day);
CREATE INDEX IF NOT EXISTS quota_uses_visitor ON rag.quota_uses (kind, visitor);
