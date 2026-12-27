/**
 * O app Express com todas as rotas do backend, sem abrir porta nem tocar no
 * banco. Fica separado de index.ts para os testes chamarem as rotas direto.
 */
import express from 'express';
import { agentChatRouter } from './routes/agentChat';
import { fineTuningRouter } from './routes/fineTuning';
import { healthRouter } from './routes/health';
import { labRouter } from './routes/lab';
import { mcpApiRouter, mcpRouter } from './routes/mcp';
import { observabilityRouter } from './routes/observability';
import { ragRouter } from './routes/rag';
import { studyRouter } from './routes/study';

export function createApp() {
  const app = express();
  // O App Service fica atrás de um proxy: o IP real do cliente vem no X-Forwarded-For.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', healthRouter);
  app.use('/api', agentChatRouter);
  app.use('/api', ragRouter);
  app.use('/api', mcpApiRouter);
  app.use('/api', studyRouter);
  app.use('/api', observabilityRouter);
  app.use('/api', labRouter);
  app.use('/api', fineTuningRouter);
  // O servidor MCP fica em /mcp, fora de /api: é o endereço que outros agentes configuram.
  app.use(mcpRouter);
  return app;
}
