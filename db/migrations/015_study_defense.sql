-- Perguntas da área de estudo sobre o projeto. O conteúdo é carregado por script, fora do repositório.
CREATE TABLE IF NOT EXISTS study.defense (
  id       text PRIMARY KEY,
  position integer NOT NULL,
  data     jsonb NOT NULL
);
