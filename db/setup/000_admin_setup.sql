-- ============================================================================
-- Setup único do banco meu_sistema_ia (rodar UMA vez, com o usuário admin).
--
-- Onde: no DBeaver, conectado ao servidor postgres-infra-compartilhada com o
--       admin (pgadmin), com o banco **meu_sistema_ia** selecionado.
-- Antes de rodar: troque a senha abaixo por uma senha forte. Ela NÃO deve ser
--       salva neste arquivo nem no GitHub; depois de rodar, desfaça a troca.
--
-- O que faz:
--   1. Cria o usuário do app, com acesso só a este banco (o servidor é
--      compartilhado com outros sistemas).
--   2. Ativa as extensões usadas pelo RAG: pgvector (busca por embeddings)
--      e pg_trgm (similaridade de texto).
--   3. Deixa o usuário do app criar os próprios schemas. As tabelas são
--      criadas pelas migrações em db/migrations, rodadas pelo próprio app.
-- ============================================================================

CREATE ROLE meu_sistema_ia_app LOGIN PASSWORD 'TROQUE-POR-UMA-SENHA-FORTE';

-- Só o usuário do app (e o admin) conectam neste banco.
REVOKE CONNECT ON DATABASE meu_sistema_ia FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE meu_sistema_ia TO meu_sistema_ia_app;

-- Permite ao app criar os schemas dele (rag, app, ...), que ficam sendo dele.
GRANT CREATE ON DATABASE meu_sistema_ia TO meu_sistema_ia_app;

-- Extensões (já liberadas no servidor em azure.extensions).
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Conferência: deve listar vector e pg_trgm.
SELECT extname, extversion FROM pg_extension WHERE extname IN ('vector', 'pg_trgm');
