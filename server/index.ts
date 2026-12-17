/**
 * Ponto de entrada do servidor Express (porta 3000 por padrão).
 *
 * - /api/*: rotas do backend (health, chat do agente com Gemini e rerank com Cohere).
 * - Desenvolvimento: monta o Vite como middleware (hot reload do front-end).
 * - Produção: serve o build estático de dist/ com fallback de SPA.
 */
import express from 'express';
import fs from 'fs';
import path from 'path';
import { config } from './config';
import { agentChatRouter } from './routes/agentChat';
import { healthRouter } from './routes/health';
import { rerankRouter } from './routes/rerank';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', healthRouter);
  app.use('/api', agentChatRouter);
  app.use('/api', rerankRouter);

  if (!config.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // npm start roda a partir da raiz do projeto (local e no Azure App Service).
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Aplicação não compilada. Execute npm run build.');
      }
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`Servidor Meu sistema de IA ativo na porta ${config.port}`);
  });
}

startServer();
