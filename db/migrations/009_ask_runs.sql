-- ============================================================================
-- 009 · Rastro do grafo de cada pergunta (LangGraph)
--
-- Uma linha por pergunta que passou pelo grafo: o que a análise decidiu
-- (ambígua, pergunta reescrita, complexidade e o porquê), o modelo que
-- respondeu, quantas tentativas, o caminho percorrido e cada passo com o tempo.
-- question já vem com os dados pessoais mascarados pelo guardrail de entrada.
-- ============================================================================

CREATE TABLE rag.ask_runs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at          timestamptz NOT NULL DEFAULT now(),
  source              text        NOT NULL,
  access_profile      text        NOT NULL,
  question            text        NOT NULL,
  standalone_question text,
  ambiguous           boolean,
  complexity          text CHECK (complexity IN ('simples', 'complexa')),
  reason              text,
  answer_model        text,
  attempts            int         NOT NULL DEFAULT 0,
  verdict             text        NOT NULL,
  path                text[]      NOT NULL,
  steps               jsonb       NOT NULL,
  query_id            uuid REFERENCES rag.queries(id) ON DELETE SET NULL,
  total_ms            int         NOT NULL
);

CREATE INDEX ask_runs_created_at_idx ON rag.ask_runs (created_at DESC);
