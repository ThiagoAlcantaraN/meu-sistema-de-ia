-- ============================================================================
-- 005 · Registro de consultas mais completo
--
-- source             de onde veio a pergunta: pipeline (etapa Busca híbrida),
--                    chat ou guardrails (etapa Guardrails)
-- searchable         chunks que o perfil podia ler na hora da busca
-- blocked_by_access  chunks que ficaram fora pelo controle de acesso
-- top_n              quantos trechos do rerank seguem para o prompt
-- O reranked passa a guardar os 10 candidatos reavaliados, não só os mantidos.
-- ============================================================================

ALTER TABLE rag.queries
  ADD COLUMN source            text    NOT NULL DEFAULT 'pipeline',
  ADD COLUMN searchable        integer,
  ADD COLUMN blocked_by_access integer,
  ADD COLUMN top_n             integer;
