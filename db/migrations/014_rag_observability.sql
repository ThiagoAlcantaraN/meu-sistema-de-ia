-- ============================================================================
-- 014 · Observabilidade das perguntas
--
-- Completa rag.ask_runs com o que faltava para responder "o que aconteceu com
-- esta pergunta?": o rastro (os mesmos spans do OpenTelemetry), o custo, a nota
-- de fidelidade e o voto de quem perguntou. As perguntas que falharam também
-- passam a ser gravadas, com verdict = 'error'.
-- ============================================================================

ALTER TABLE rag.ask_runs
  ADD COLUMN trace_id     text,
  ADD COLUMN spans        jsonb,
  ADD COLUMN cost_usd     double precision,
  ADD COLUMN faithfulness double precision,
  -- Categoria da falha (ex.: cohere, limite-anthropic). A mensagem original fica só no log do servidor.
  ADD COLUMN error_kind   text,
  ADD COLUMN feedback     smallint CHECK (feedback IN (-1, 1)),
  ADD COLUMN feedback_at  timestamptz;
