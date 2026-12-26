-- Cada "Limpar" do bloco de custos. A tela soma a partir do mais recente; as
-- operações antigas continuam em rag.usage_operations, então dá para voltar atrás.
CREATE TABLE IF NOT EXISTS rag.cost_resets (
  id       bigserial PRIMARY KEY,
  reset_at timestamptz NOT NULL DEFAULT now()
);
