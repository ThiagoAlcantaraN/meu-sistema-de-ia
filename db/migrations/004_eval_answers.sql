-- ============================================================================
-- 004 · Fidelidade das respostas nos Evals
--
-- answer  resultado da resposta gerada para o caso (quando a rodada mede a
--         fidelidade): veredito dos guardrails, afirmações apoiadas e tempos.
-- ============================================================================

ALTER TABLE rag.eval_results ADD COLUMN answer jsonb;
