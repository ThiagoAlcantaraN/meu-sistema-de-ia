/**
 * Dois grupos de testes:
 * - unit: regras puras, sem banco e sem rede. Rodam em paralelo.
 * - integration: a aplicação de verdade contra um Postgres com pgvector. Só a
 *   Cohere e o Claude são simulados (tests/support/fakeApis.ts).
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
          setupFiles: ['tests/support/unitSetup.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          globalSetup: ['tests/support/databaseSetup.ts'],
          setupFiles: ['tests/support/integrationSetup.ts'],
          // Um banco só para todos: os arquivos rodam um de cada vez, e cada um começa com as tabelas vazias.
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['server/rag/**', 'server/ai/**', 'server/http/**', 'server/routes/rag.ts', 'src/modules/rag/engine/**', 'src/shared/rbac/**'],
      reporter: ['text', 'html'],
    },
  },
});
