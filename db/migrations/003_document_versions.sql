-- ============================================================================
-- 003 · Versões de documento e seleção para consulta
--
-- version  número da versão dentro do mesmo nome de arquivo (1, 2, 3...).
--          Enviar um arquivo com um nome que já existe cria a próxima versão.
-- active   o documento entra na consulta (chat, busca em todos e Evals).
--          Uma versão nova entra marcada e tira as anteriores da consulta,
--          que continuam no banco para comparar ou voltar.
-- ============================================================================

ALTER TABLE rag.documents
  ADD COLUMN version integer NOT NULL DEFAULT 1,
  ADD COLUMN active  boolean NOT NULL DEFAULT true;

CREATE INDEX documents_file_name_idx ON rag.documents (lower(file_name), version);
