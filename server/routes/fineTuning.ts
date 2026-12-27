/**
 * API do simulador de fine-tuning (server/fineTuning). Só com o login da área
 * de estudo, e sem banco: o arquivo chega no pedido e some com a resposta.
 *
 * POST /api/fine-tuning/estimate  { jsonl } → chamadas, tokens e custo máximo, sem chamar o modelo
 * POST /api/fine-tuning/compare   { jsonl } → a rodada real, antes e depois
 */
import { Router, type RequestHandler } from 'express';
import { findContradictions, parseDataset, type ExampleRow } from '../../src/modules/fine-tuning/engine/dataset';
import { claudeClient } from '../ai/claudeClient';
import { compareRound, estimateRound } from '../fineTuning/compare';
import { rateLimit } from '../http/rateLimit';
import { requireStudy } from '../study/auth';

export const fineTuningRouter = Router();

// Antes de todas: rota nova daqui já nasce fechada.
fineTuningRouter.use('/fine-tuning', requireStudy);

/** Repete no servidor a conferência da tela: um pedido feito por fora também não roda com erro. */
const validRows: RequestHandler = (req, res, next) => {
  const jsonl: unknown = req.body?.jsonl;
  if (typeof jsonl !== 'string') return res.status(400).json({ error: 'Envie o conteúdo do arquivo .jsonl.' });
  const { rows, problems } = parseDataset(jsonl);
  if (problems.length) {
    const [{ line, message }] = problems;
    return res.status(400).json({ error: line ? `Linha ${line}: ${message}` : message });
  }
  if (findContradictions(rows).length) return res.status(400).json({ error: 'Resolva as contradições antes de rodar.' });
  res.locals.rows = rows;
  next();
};

fineTuningRouter.post('/fine-tuning/estimate', validRows, (_req, res) => res.json(estimateRound(res.locals.rows as ExampleRow[])));

fineTuningRouter.post('/fine-tuning/compare', validRows, rateLimit({ windowMs: 15 * 60_000, max: 10 }), async (_req, res) => {
  if (!claudeClient) return res.status(503).json({ error: 'ANTHROPIC_API_KEY não configurada no servidor.' });
  try {
    res.json(await compareRound(res.locals.rows as ExampleRow[]));
  } catch (error) {
    console.error('POST /api/fine-tuning/compare:', (error as Error).message);
    res.status(502).json({ error: 'O modelo não respondeu. A rodada foi descartada, para uma falha não contar como erro.' });
  }
});
