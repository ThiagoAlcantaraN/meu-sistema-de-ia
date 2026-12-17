-- ============================================================================
-- 006 · Origem desconhecida nas consultas antigas
--
-- As consultas gravadas antes da 005 não registravam de onde vieram (busca da
-- pipeline, chat ou guardrails). Em vez de assumir "pipeline" para todas, a
-- origem delas fica vazia. Elas são as únicas sem a coluna searchable.
-- ============================================================================

ALTER TABLE rag.queries
  ALTER COLUMN source DROP NOT NULL,
  ALTER COLUMN source DROP DEFAULT;

UPDATE rag.queries SET source = NULL WHERE searchable IS NULL;
