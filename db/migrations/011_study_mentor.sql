-- ============================================================================
-- 011 · Mentor de carreira na área de estudo (privada)
--
-- Vagas e entrevistas que eu colo para o mentor analisar, os cards que ele cria
-- a partir das lacunas (entram na mesma repetição espaçada) e as configurações
-- do mentor (meu perfil e o plano de estudo mais recente).
-- ============================================================================

-- Vagas: a descrição colada e a análise do mentor (aderência, lacunas, perguntas).
CREATE TABLE study.jobs (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  company      text        NOT NULL,
  role         text        NOT NULL DEFAULT '',
  description  text        NOT NULL,
  status       text        NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'error')),
  error        text,
  analysis     jsonb
);

-- Entrevistas: a transcrição e o raio-x do mentor.
CREATE TABLE study.interviews (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   timestamptz NOT NULL DEFAULT now(),
  company      text        NOT NULL,
  job_id       uuid        REFERENCES study.jobs (id) ON DELETE SET NULL,
  transcript   text        NOT NULL,
  status       text        NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'error')),
  error        text,
  analysis     jsonb
);

-- Cards criados pelo mentor. A trilha é 'vaga:<id>' ou 'entrevistas'.
CREATE TABLE study.custom_cards (
  id           text        PRIMARY KEY,
  created_at   timestamptz NOT NULL DEFAULT now(),
  track        text        NOT NULL,
  source_kind  text        NOT NULL CHECK (source_kind IN ('job', 'interview')),
  source_id    uuid        NOT NULL,
  title        text        NOT NULL,
  points       jsonb       NOT NULL,
  source       text        NOT NULL DEFAULT ''
);

CREATE INDEX custom_cards_source_idx ON study.custom_cards (source_id);

-- Chave e valor: 'profile' (meu perfil para o mentor) e 'plan' (último plano).
CREATE TABLE study.settings (
  key          text        PRIMARY KEY,
  value        jsonb       NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
