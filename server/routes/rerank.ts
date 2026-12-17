/**
 * POST /api/rerank — reordena os candidatos da busca híbrida com o Cohere Rerank.
 * A chave (COHERE_API_KEY) só existe no servidor. Sem ela, responde 503 e o
 * front-end usa o reranker local.
 */
import { Router } from 'express';
import { config } from '../config';

interface RerankDocument {
  id: string;
  text: string;
}

interface CohereRerankResponse {
  results?: { index: number; relevance_score: number }[];
  message?: string;
}

export const rerankRouter = Router();

rerankRouter.post('/rerank', async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const documents: RerankDocument[] = Array.isArray(req.body?.documents)
    ? req.body.documents
        .filter((d: unknown): d is RerankDocument => {
          const doc = d as RerankDocument;
          return typeof doc?.id === 'string' && typeof doc?.text === 'string';
        })
        .slice(0, 50)
    : [];
  const topN = Math.max(1, Math.min(Number(req.body?.topN) || 4, documents.length || 1));

  if (!query || documents.length === 0) {
    return res.status(400).json({ error: 'Envie a pergunta e ao menos um trecho.' });
  }
  if (!config.cohereApiKey) {
    return res.status(503).json({ error: 'COHERE_API_KEY não configurada no servidor.' });
  }

  try {
    const response = await fetch('https://api.cohere.com/v2/rerank', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.cohereApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.cohereRerankModel,
        query,
        documents: documents.map((d) => d.text.slice(0, 4000)),
        top_n: topN,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await response.json()) as CohereRerankResponse;
    if (!response.ok || !Array.isArray(data.results)) {
      throw new Error(data.message || `Cohere respondeu ${response.status}`);
    }
    return res.json({
      model: config.cohereRerankModel,
      results: data.results.map((r) => ({ id: documents[r.index].id, score: r.relevance_score })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'erro desconhecido';
    console.error('Erro em /api/rerank:', message);
    return res.status(502).json({ error: `Falha ao consultar a Cohere: ${message}` });
  }
});
