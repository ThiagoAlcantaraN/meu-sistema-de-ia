-- ============================================================================
-- 013 · Níveis de senioridade na área de estudo (privada)
--
-- Cada resposta corrigida vira uma evidência: a área, a dificuldade da pergunta,
-- o nível que a resposta mostrou e a velocidade. O nível de cada área é calculado
-- na leitura (server/study/levels.ts).
-- ============================================================================

CREATE TABLE study.evidence (
  id              uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at      timestamptz  NOT NULL DEFAULT now(),
  kind            text         NOT NULL CHECK (kind IN ('review', 'placement', 'drill')),
  area            text         NOT NULL,
  card_id         text,
  question        text         NOT NULL,
  answer          text         NOT NULL DEFAULT '',
  question_level  text,
  shown_level     text         NOT NULL CHECK (shown_level IN ('iniciante', 'junior', 'pleno', 'senior', 'especialista')),
  choices_correct smallint     NOT NULL DEFAULT 0,
  choices_total   smallint     NOT NULL DEFAULT 0,
  choice_ms       integer,
  think_ms        integer,
  score           numeric(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  reason          text         NOT NULL DEFAULT '',
  next_step       text         NOT NULL DEFAULT ''
);

CREATE INDEX evidence_area_idx ON study.evidence (area, created_at DESC);

-- A área de competência de cada card criado pelo mentor.
ALTER TABLE study.custom_cards ADD COLUMN area text;
