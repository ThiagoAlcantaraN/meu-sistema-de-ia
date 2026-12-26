import type { Express } from 'express';
import request from 'supertest';
import type { DocumentJob } from '../../src/shared/types/pipelineQueue';

export const documentJobs = async (app: Express) => (await request(app).get('/api/rag/queue/documents')).body.jobs as DocumentJob[];

/** Espera o worker terminar um trabalho, com ou sem sucesso. */
export async function finishedJob(app: Express, id: string): Promise<DocumentJob> {
  for (;;) {
    const job = (await documentJobs(app)).find((j) => j.id === id);
    if (job?.status === 'done' || job?.status === 'dead') return job;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

/**
 * Espera a fila esvaziar. O Postgres embutido dos testes locais atende uma conexão
 * de cada vez e pode trocar respostas se o worker ainda estiver gravando.
 */
export async function idleQueue(app: Express): Promise<void> {
  while ((await documentJobs(app)).some((j) => j.status === 'waiting' || j.status === 'processing')) {
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}
