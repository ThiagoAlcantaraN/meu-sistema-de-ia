import type { TestProject } from 'vitest/node';
import { startLocalDatabase } from './localDatabase';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Roda uma vez, antes de todos os testes de integração. */
export default async function setup(project: TestProject) {
  const database = await startLocalDatabase();
  project.provide('databaseUrl', database.url);
  return database.stop;
}
