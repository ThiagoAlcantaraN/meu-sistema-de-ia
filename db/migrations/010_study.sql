-- ============================================================================
-- 010 · Estudo com repetição espaçada (área privada)
--
-- Os cards (conceito e pontos-chave) ficam no código do servidor; aqui fica
-- só o progresso: o estado do agendador FSRS de cada card e cada revisão.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS study;

-- Estado FSRS de cada card já estudado. Card sem linha aqui é "novo".
CREATE TABLE study.card_state (
  card_id     text        PRIMARY KEY,
  fsrs        jsonb       NOT NULL,
  due         timestamptz NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX card_state_due_idx ON study.card_state (due);

-- Uma linha por card revisado numa sessão.
CREATE TABLE study.reviews (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  card_id     text        NOT NULL,
  page        text        NOT NULL,
  topic       text        NOT NULL,
  questions   jsonb       NOT NULL,
  answers     jsonb       NOT NULL,
  correct     smallint    NOT NULL CHECK (correct BETWEEN 0 AND 3),
  rating      text        NOT NULL CHECK (rating IN ('again', 'hard', 'good', 'easy')),
  next_due    timestamptz NOT NULL,
  xp          integer     NOT NULL DEFAULT 0
);

CREATE INDEX reviews_created_idx ON study.reviews (created_at DESC);
CREATE INDEX reviews_card_idx ON study.reviews (card_id, created_at DESC);
