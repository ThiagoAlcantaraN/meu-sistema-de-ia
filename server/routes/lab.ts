/**
 * API do Laboratório de Filas e Cache (server/lab). Só existe com LAB_ENABLED,
 * fora de produção, e só responde à conta de LAB_ALLOWED_ACCOUNT:
 *
 * GET  /api/lab/status       ligado, e com que ajustes
 * POST /api/lab/simulations  LabOptions → 202 e o id; 409 se já houver uma rodando
 * GET  /api/lab/state        o que está acontecendo agora e as últimas execuções
 * POST /api/lab/stop         para a simulação
 * POST /api/lab/documents/:id/changed  "Documento mudou": apaga do cache as respostas que saíram dele
 * POST /api/lab/cache/clear  esvazia o cache
 */
import { Router } from 'express';
import { LAB_SIMILARITY, LAB_SIZES, LAB_TTL_SECONDS, LAB_WORKERS, type LabSize, type LabStatus, type LabWorkers } from '../../src/shared/types/lab';
import { requireLab } from '../lab/access';
import { labConfig } from '../lab/config';
import { DOCUMENTS } from '../lab/dataset';
import { BusyError, clearCache, documentChanged, simulationState, startSimulation, stopSimulation } from '../lab/simulation';

export const labRouter = Router();

// Antes de todas: rota nova do laboratório já nasce fechada.
labRouter.use('/lab', requireLab);

labRouter.get('/lab/status', (_req, res) => {
  const { parallelPerWorker, maxAttempts, llmMinMs, llmMaxMs, directWaitMs, directBacklog, failureRate, spreadMs, minSimilarity, ttlSeconds } = labConfig;
  const status: LabStatus = {
    enabled: true,
    settings: { parallelPerWorker, maxAttempts, llmMinMs, llmMaxMs, directWaitMs, directBacklog, failureRate, spreadMs, minSimilarity, ttlSeconds },
  };
  res.json(status);
});

const within = (value: unknown, { min, max }: { min: number; max: number }) =>
  typeof value === 'number' && value >= min && value <= max;

labRouter.post('/lab/simulations', async (req, res) => {
  const { size, workers, useQueue, useCache, spread, minSimilarity, ttlSeconds } = req.body ?? {};
  if (!LAB_SIZES.includes(size as LabSize)) return res.status(400).json({ error: 'Escolha 10, 100 ou 1.000 perguntas.' });
  if (!LAB_WORKERS.includes(workers as LabWorkers)) return res.status(400).json({ error: 'Escolha 1, 3 ou 5 workers.' });
  if (![useQueue, useCache, spread].every((flag) => typeof flag === 'boolean')) {
    return res.status(400).json({ error: 'Diga se é com fila, com cache e com chegada espalhada.' });
  }
  if (!within(minSimilarity, LAB_SIMILARITY)) return res.status(400).json({ error: 'A similaridade mínima vai de 0,50 a 1.' });
  if (!within(ttlSeconds, LAB_TTL_SECONDS)) return res.status(400).json({ error: 'A validade vai de 1 a 3.600 segundos.' });
  try {
    const { id } = await startSimulation({ size, workers, useQueue, useCache, spread, minSimilarity, ttlSeconds });
    res.status(202).json({ id });
  } catch (error) {
    if (error instanceof BusyError) return res.status(409).json({ error: error.message });
    console.error('POST /api/lab/simulations:', (error as Error).message);
    res.status(500).json({ error: 'Não consegui iniciar a simulação.' });
  }
});

labRouter.get('/lab/state', (_req, res) => res.json(simulationState()));

labRouter.post('/lab/stop', async (_req, res) => res.json({ stopped: await stopSimulation() }));

labRouter.post('/lab/documents/:id/changed', (req, res) => {
  if (!Object.hasOwn(DOCUMENTS, req.params.id)) return res.status(404).json({ error: 'Documento desconhecido.' });
  res.json({ removed: documentChanged(req.params.id) });
});

labRouter.post('/lab/cache/clear', (_req, res) => {
  clearCache();
  res.json({ cleared: true });
});

labRouter.use('/lab', (_req, res) => res.status(404).json({ error: 'Rota inexistente no laboratório.' }));
