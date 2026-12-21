-- Teste de nivelamento em andamento: sobrevive a F5, reinício do servidor e deploy.
CREATE TABLE IF NOT EXISTS study.placements (
  id         uuid        PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  status     text        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'finished', 'abandoned')),
  -- Perguntas sorteadas, posição atual e as alternativas escolhidas.
  state      jsonb       NOT NULL,
  result     jsonb
);

-- Cada resposta aberta, gravada na hora; a correção chega depois, em segundo plano.
CREATE TABLE IF NOT EXISTS study.placement_answers (
  placement_id uuid     NOT NULL REFERENCES study.placements (id) ON DELETE CASCADE,
  idx          smallint NOT NULL,
  question     text     NOT NULL,
  answer       text     NOT NULL,
  think_ms     integer,
  evidence     jsonb,
  PRIMARY KEY (placement_id, idx)
);
