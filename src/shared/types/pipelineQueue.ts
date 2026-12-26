/** O que as telas de fila e cache da pipeline de RAG recebem do servidor. */

export type JobEventType = 'entrou' | 'pegou' | 'parse' | 'chunking' | 'embedding' | 'gravacao' | 'falhou' | 'pronto' | 'dlq';

/** Um momento da passagem do documento pela fila. */
export interface JobEvent {
  at: string;
  type: JobEventType;
  note?: string;
}

export interface JobResult {
  created: boolean;
  version?: number;
  chunks?: number;
}

export interface DocumentJob {
  id: string;
  kind: 'index' | 'reindex';
  title: string;
  status: 'waiting' | 'processing' | 'done' | 'dead';
  attempts: number;
  documentId: string | null;
  result: JobResult | null;
  events: JobEvent[];
}

export interface DocumentQueueState {
  /** Relógio do servidor: a tela conta o tempo por ele. */
  now: string;
  workers: number;
  maxAttempts: number;
  jobs: DocumentJob[];
}

/** Um passo da pergunta, com a hora em que começou. `endedAt` é null no passo em andamento. */
export interface QuestionStep {
  node: string;
  startedAt: string;
  endedAt: string | null;
  detail?: string;
}

export interface QueuedQuestion {
  id: string;
  question: string;
  accessProfile: string;
  running: boolean;
  verdict: string | null;
  cache: { status: 'hit' | 'miss' | 'off'; kind?: 'exact' | 'semantic' } | null;
  steps: QuestionStep[];
}

export interface QuestionQueueState {
  now: string;
  /** Quantas são atendidas ao mesmo tempo. */
  slots: number;
  maxWaiting: number;
  questions: QueuedQuestion[];
}

export interface CacheEntry {
  id: string;
  question: string;
  accessProfile: string;
  hits: number;
  createdAt: string;
  lastHitAt: string | null;
  expiresAt: string;
  /** false: os documentos mudaram depois dela, então não é mais encontrada. */
  valid: boolean;
}
