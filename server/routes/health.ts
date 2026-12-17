/**
 * GET /api/health — diagnóstico simples, sem expor segredos.
 * Usado pelo front-end (para habilitar o modo API real) e pelo smoke test do CI/CD.
 */
import { Router } from 'express';
import { claudeClient } from '../ai/claudeClient';
import { config } from '../config';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    claudeConfigured: Boolean(claudeClient),
    model: config.claudeModel,
    cohereConfigured: Boolean(config.cohereApiKey),
    databaseConfigured: Boolean(config.databaseUrl),
  });
});
