-- ============================================================================
-- 007 · Custo de cada operação da pipeline
--
-- Uma linha por operação (indexar, buscar, perguntar, caso de eval), com as
-- chamadas aos modelos que ela fez e o custo de cada uma em dólar, pelos
-- tokens e buscas que a Cohere e a Anthropic informaram na resposta.
--
-- events   [{ stage, provider, model, inputTokens, outputTokens, searchUnits, costUsd }]
-- baseline o que a mesma operação custaria sem roteamento: o Claude Opus
--          fazendo tudo, com os documentos inteiros no prompt (estimativa).
-- ============================================================================

CREATE TABLE rag.usage_operations (
  id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at              timestamptz NOT NULL DEFAULT now(),
  operation               text        NOT NULL,   -- ingest | search | ask | eval
  source                  text,                   -- pipeline | chat | guardrails | evals
  events                  jsonb       NOT NULL,
  cost_usd                numeric(14, 8) NOT NULL,
  baseline_input_tokens   integer     NOT NULL DEFAULT 0,
  baseline_output_tokens  integer     NOT NULL DEFAULT 0,
  baseline_usd            numeric(14, 8) NOT NULL DEFAULT 0
);

CREATE INDEX usage_operations_created_at ON rag.usage_operations (created_at DESC);
