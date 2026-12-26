/** Contrato entre o servidor e a tela do Laboratório de Filas e Cache. */
export const LAB_SIZES = [10, 100, 1000] as const;
export const LAB_WORKERS = [1, 3, 5] as const;
export type LabSize = (typeof LAB_SIZES)[number];
export type LabWorkers = (typeof LAB_WORKERS)[number];

export interface LabOptions {
  size: LabSize;
  workers: LabWorkers;
  useQueue: boolean;
}

/** na-fila → processando → concluida; aguardando-retry volta para processando; os outros são finais. */
export type LabQuestionStatus =
  | 'na-fila'
  | 'processando'
  | 'aguardando-retry'
  | 'concluida'
  | 'dlq'
  | 'erro'
  | 'timeout'
  | 'recusada'
  | 'parada';

export interface LabQuestionView {
  id: string;
  text: string;
  status: LabQuestionStatus;
  /** De onde veio a resposta. */
  origin: 'LLM' | null;
  attempts: number;
  /** Da chegada até a resposta. */
  ms: number | null;
  answer: string | null;
  error: string | null;
}

export interface LabMetrics {
  received: number;
  /** Esperando: na fila (ou por uma vaga, no modo sem fila), sem contar quem espera uma nova tentativa. */
  waiting: number;
  retrying: number;
  processing: number;
  done: number;
  /** Com fila: perguntas que falharam ao menos uma vez. Sem fila: as que terminaram sem resposta. */
  failed: number;
  dlq: number;
  timeouts: number;
  refused: number;
  retries: number;
  duplicatesIgnored: number;
  llmCalls: number;
  /** Tempo médio, da chegada à resposta, das concluídas. */
  avgMs: number | null;
  /** Quanto a requisição ficou aberta, em média: com fila, só até devolver o ID. */
  avgRequestMs: number | null;
  totalMs: number;
  /** Concluídas por segundo. */
  throughput: number | null;
  /** Estimativa: 1 milhão dividido pela vazão medida. */
  millionSeconds: number | null;
}

export interface LabRun {
  id: string;
  options: LabOptions;
  status: 'rodando' | 'concluida' | 'parada';
  startedAt: string;
  metrics: LabMetrics;
}

export interface LabState {
  run: LabRun | null;
  /** As mais recentes a mudar, até o limite da tela. */
  questions: LabQuestionView[];
  deadLetters: LabQuestionView[];
  /** Execuções terminadas, da mais nova para a mais antiga. */
  history: LabRun[];
}

export interface LabStatus {
  enabled: true;
  settings: {
    parallelPerWorker: number;
    maxAttempts: number;
    llmMinMs: number;
    llmMaxMs: number;
    directWaitMs: number;
    directBacklog: number;
    failureRate: number;
  };
}
