-- ============================================================================
-- 008 · Rastro completo de cada busca
--
-- query_embedding  o vetor da pergunta (Cohere, input_type search_query)
-- O fused passa a guardar também um retrato de cada candidato (documento,
-- seção, começo do texto e as palavras da pergunta que ele contém), para o
-- rastro continuar legível depois que o documento for removido.
-- ============================================================================

ALTER TABLE rag.queries ADD COLUMN query_embedding vector(1024);
