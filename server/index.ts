/**
 * Ponto de entrada do servidor Express (porta 3000 por padrão).
 *
 * - /api/*: rotas do backend (health, chat do agente com Claude, pipeline de RAG e a tela de MCP).
 * - /mcp: o servidor MCP (JSON-RPC por HTTP), para qualquer agente usar as tools.
 * - Desenvolvimento: monta o Vite como middleware (hot reload do front-end).
 * - Produção: serve o build estático de dist/ com fallback de SPA.
 */
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApp } from './app';
import { config } from './config';
import { runMigrations } from './db/migrate';
import { flushTraces } from './observability/tracing';
import { startDocumentWorker } from './rag/documentQueue';

async function startServer() {
  // Aplica as migrações pendentes do banco antes de aceitar requisições.
  if (config.databaseUrl) {
    try {
      await runMigrations();
      // Documentos que ficaram na fila quando o servidor parou.
      startDocumentWorker();
    } catch (error) {
      console.error('Falha ao migrar o banco:', (error as Error).message);
    }
  }

  const app = createApp();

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

// O App Service avisa antes de parar: dá tempo de enviar os traces que estão na fila.
process.once('SIGTERM', () => {
  setTimeout(() => process.exit(0), 5_000).unref();
  void flushTraces().finally(() => process.exit(0));
});

startServer();
