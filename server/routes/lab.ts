/**
 * API do Laboratório de Filas e Cache (server/lab). Só existe com LAB_ENABLED,
 * fora de produção, e só responde à conta de LAB_ALLOWED_ACCOUNT:
 *
 * GET  /api/lab/status       ligado, e com que ajustes
 * POST /api/lab/simulations  { size, workers, useQueue } → 202 e o id; 409 se já houver uma rodando
 * GET  /api/lab/state        o que está acontecendo agora e as últimas execuções
 * POST /api/lab/stop         para a simulação
 */
import { Router } from 'express';
import { LAB_SIZES, LAB_WORKERS, type LabSize, type LabStatus, type LabWorkers } from '../../src/shared/types/lab';
import { requireLab } from '../lab/access';
import { labConfig } from '../lab/config';
import { BusyError, simulationState, startSimulation, stopSimulation } from '../lab/simulation';

export const labRouter = Router();

// Antes de todas: rota nova do laboratório já nasce fechada.
labRouter.use('/lab', requireLab);

labRouter.get('/lab/status', (_req, res) => {
  const { parallelPerWorker, maxAttempts, llmMinMs, llmMaxMs, directWaitMs, directBacklog, failureRate } = labConfig;
  const status: LabStatus = {
    enabled: true,
    settings: { parallelPerWorker, maxAttempts, llmMinMs, llmMaxMs, directWaitMs, directBacklog, failureRate },
  };
  res.json(status);
});

labRouter.post('/lab/simulations', async (req, res) => {
  const { size, workers, useQueue } = req.body ?? {};
  if (!LAB_SIZES.includes(size as LabSize)) return res.status(400).json({ error: 'Escolha 10, 100 ou 1.000 perguntas.' });
  if (!LAB_WORKERS.includes(workers as LabWorkers)) return res.status(400).json({ error: 'Escolha 1, 3 ou 5 workers.' });
  if (typeof useQueue !== 'boolean') return res.status(400).json({ error: 'Diga se é com ou sem fila.' });
  try {
    const { id } = await startSimulation({ size, workers, useQueue });
    res.status(202).json({ id });
  } catch (error) {
    if (error instanceof BusyError) return res.status(409).json({ error: error.message });
    console.error('POST /api/lab/simulations:', (error as Error).message);
    res.status(500).json({ error: 'Não consegui iniciar a simulação.' });
  }
});

labRouter.get('/lab/state', (_req, res) => res.json(simulationState()));

labRouter.post('/lab/stop', async (_req, res) => res.json({ stopped: await stopSimulation() }));

labRouter.use('/lab', (_req, res) => res.status(404).json({ error: 'Rota inexistente no laboratório.' }));
