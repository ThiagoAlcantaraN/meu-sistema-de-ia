/** Contrato entre o servidor e a tela do Laboratório de Filas e Cache. */
export const LAB_SIZES = [10, 100, 1000] as const;
export const LAB_WORKERS = [1, 3, 5] as const;
export type LabSize = (typeof LAB_SIZES)[number];
export type LabWorkers = (typeof LAB_WORKERS)[number];

export interface LabOptions {
  size: LabSize;
  workers: LabWorkers;
  useQueue: boolean;
  useCache: boolean;
  /** Similaridade mínima, de 0 a 1, para o cache semântico. */
  minSimilarity: number;
  /** Por quanto tempo uma resposta vale. */
  ttlSeconds: number;
  /** false: chegam todas juntas. true: espalhadas, como num dia normal, para o cache ter tempo de encher. */
  spread: boolean;
}
/** Limites do que a tela deixa ajustar; o servidor confere de novo. */
export const LAB_SIMILARITY = { min: 0.5, max: 1 };
export const LAB_TTL_SECONDS = { min: 1, max: 3600 };

export type LabOrigin = 'LLM' | 'cache exato' | 'cache semântico' | 'reaproveitada';

/** na-fila → processando → concluida; aguardando-retry volta para processando; os outros são finais. */
export type LabQuestionStatus =
  | 'na-fila'
  /** A mesma pergunta já está sendo respondida: espera por ela. */
  | 'aguardando-igual'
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
  origin: LabOrigin | null;
  /** A pergunta de quem veio a resposta, quando não era idêntica. */
  source: { question: string; similarity: number } | null;
  /** Tem dado pessoal: não passa pelo cache. */
  personal: boolean;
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
  /** Esperando a resposta de outra igual. */
  following: number;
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
  exactHits: number;
  semanticHits: number;
  reused: number;
  /** Concluídas sem chamar a LLM. */
  llmAvoided: number;
  personal: number;
  /** Respostas que vieram de uma pergunta de outro assunto: o cache confundiu. Tem que ser zero. */
  wrongAnswers: number;
  /** Tempo médio das que vieram prontas do cache, das que esperaram outra e das que foram à LLM. */
  avgHitMs: number | null;
  avgReusedMs: number | null;
  avgLlmMs: number | null;
  /** Tempo médio, da chegada à resposta, das concluídas. */
  avgMs: number | null;
  /** Quanto a requisição ficou aberta, em média: com fila, só até devolver o ID. */
  avgRequestMs: number | null;
  totalMs: number;
  /** Concluídas por segundo. */
  throughput: number | null;
  /** Estimativa: 1 milhão dividido pela vazão medida. Null com chegada espalhada: ali quem dita o ritmo é a chegada. */
  millionSeconds: number | null;
}

export interface LabRun {
  id: string;
  options: LabOptions;
  status: 'rodando' | 'concluida' | 'parada';
  startedAt: string;
  /** Respostas que o cache já tinha quando começou. */
  cachedAtStart: number;
  metrics: LabMetrics;
}

export interface LabCacheState {
  answers: number;
  documents: { id: string; name: string; answers: number; version: number }[];
}

export interface LabState {
  run: LabRun | null;
  /** As mais recentes a mudar, até o limite da tela. */
  questions: LabQuestionView[];
  deadLetters: LabQuestionView[];
  /** Execuções terminadas, da mais nova para a mais antiga. */
  history: LabRun[];
  cache: LabCacheState;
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
    spreadMs: number;
    minSimilarity: number;
    ttlSeconds: number;
  };
}
