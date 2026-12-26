/**
 * As simulações do laboratório: uma por vez, com o resumo das últimas para
 * comparar. Tudo na memória.
 */
import { randomBytes } from 'node:crypto';
import type { LabOptions, LabRun, LabState } from '../../src/shared/types/lab';
import { labConfig } from './config';
import { buildQuestions, seededRandom } from './dataset';
import { MemoryQueue } from './memoryQueue';
import { QuestionService } from './questionService';

const HISTORY = 8;
const SHOWN = 60;
/** Chegam todas juntas, mas em blocos, para o site continuar respondendo. */
const ARRIVAL_BLOCK = 50;

export class BusyError extends Error {}

interface Current {
  id: string;
  options: LabOptions;
  startedAt: string;
  clock: number;
  status: LabRun['status'];
  totalMs: number | null;
  service: QuestionService;
  finished: Promise<void>;
}

let current: Current | null = null;
let history: LabRun[] = [];

const toRun = (c: Current): LabRun => ({
  id: c.id,
  options: c.options,
  status: c.status,
  startedAt: c.startedAt,
  metrics: c.service.metrics(c.totalMs ?? performance.now() - c.clock),
});

export async function startSimulation(options: LabOptions): Promise<{ id: string; finished: Promise<void> }> {
  if (current?.status === 'rodando') throw new BusyError('Já há uma simulação rodando. Pare a atual ou espere terminar.');
  const id = randomBytes(3).toString('hex');
  const service = new QuestionService(id, options, new MemoryQueue<string>());
  const run: Current = {
    id,
    options,
    startedAt: new Date().toISOString(),
    clock: performance.now(),
    status: 'rodando',
    totalMs: null,
    service,
    finished: Promise.resolve(),
  };
  // Marca antes de qualquer espera: dois pedidos juntos não passam os dois.
  current = run;
  run.finished = drive(run).catch(async (error) => {
    // Parar no meio da chegada fecha a fila: publicar nela falha, e isso é esperado.
    if (run.status === 'rodando') console.error('Simulação do laboratório falhou:', (error as Error).message);
    await end(run, 'parada');
  });
  return { id, finished: run.finished };
}

async function drive(run: Current) {
  const { service, options } = run;
  await service.start();
  const random = seededRandom(options.size + 1);
  const questions = buildQuestions(options.size);
  for (let i = 0; i < questions.length && run.status === 'rodando'; i += ARRIVAL_BLOCK) {
    for (const question of questions.slice(i, i + ARRIVAL_BLOCK)) {
      const accepted = service.receive(question);
      if (options.useQueue) {
        const { id } = await accepted;
        if (random() < labConfig.duplicateRate) await service.resend(id);
      } else {
        // Sem fila a promessa só resolve com a resposta: ninguém espera por ela aqui.
        void accepted;
      }
    }
    await new Promise((resolve) => setImmediate(resolve));
  }
  while (run.status === 'rodando' && !(await service.idle())) await new Promise((resolve) => setTimeout(resolve, 20));
  if (run.status === 'rodando') await end(run, 'concluida');
}

async function end(run: Current, status: 'concluida' | 'parada') {
  if (run.status !== 'rodando') return;
  run.totalMs = performance.now() - run.clock;
  run.status = status;
  await run.service.stop();
  history = [toRun(run), ...history].slice(0, HISTORY);
}

/** Devolve false se não havia nada rodando. */
export async function stopSimulation(): Promise<boolean> {
  if (current?.status !== 'rodando') return false;
  await end(current, 'parada');
  return true;
}

export function simulationState(): LabState {
  return {
    run: current && toRun(current),
    questions: current?.service.questions(SHOWN) ?? [],
    deadLetters: current?.service.questions(20, 'dlq') ?? [],
    history,
  };
}

/** Para os testes começarem do zero. */
export async function resetLab() {
  await stopSimulation();
  current = null;
  history = [];
}
