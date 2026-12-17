/**
 * GET /api/health — diagnóstico simples, sem expor segredos.
 * Usado pelo front-end (para habilitar o modo API real) e pelo smoke test do CI/CD.
 */
import { Router } from 'express';
import { geminiClient } from '../ai/geminiClient';
import { config } from '../config';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(geminiClient),
    model: config.geminiModel,
    cohereConfigured: Boolean(config.cohereApiKey),
  });
});
