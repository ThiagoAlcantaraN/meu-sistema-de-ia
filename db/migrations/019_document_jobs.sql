-- A fila de documentos a indexar (server/rag/documentQueue.ts). O worker pega um
-- trabalho por vez com FOR UPDATE SKIP LOCKED; `events` guarda a passagem de cada
-- documento pela fila, que a tela mostra e deixa rever.
CREATE TABLE IF NOT EXISTS rag.jobs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('index', 'reindex')),
  title       text NOT NULL,
  -- O documento inteiro, só enquanto está na fila: some quando o trabalho termina.
  payload     jsonb,
  status      text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'processing', 'done', 'dead')),
  attempts    int NOT NULL DEFAULT 0,
  run_after   timestamptz NOT NULL DEFAULT now(),
  -- Passou desta hora sem terminar: o worker caiu, e outro pode pegar.
  lease_until timestamptz,
  -- O uso reservado em rag.quota_uses, para devolver se não houver gasto.
  quota_id    bigint,
  document_id uuid,
  result      jsonb,
  events      jsonb NOT NULL DEFAULT '[]',
  seq         bigserial,
  created_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS jobs_pending ON rag.jobs (seq) WHERE status IN ('waiting', 'processing');
