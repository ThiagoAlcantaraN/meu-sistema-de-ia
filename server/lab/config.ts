/**
 * Ajustes do laboratório. Tudo tem um padrão; as variáveis só servem para
 * experimentar. Quem liga o laboratório é LAB_ENABLED, em server/config.ts.
 */
const number = (name: string, fallback: number, min: number, max: number) => {
  const raw = process.env[name]?.trim();
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
};

export const labConfig = {
  /** Perguntas que um worker atende ao mesmo tempo: esperar a LLM quase não usa CPU. */
  parallelPerWorker: number('LAB_PARALLEL_PER_WORKER', 10, 1, 50),
  llmMinMs: number('LAB_LLM_MIN_MS', 1000, 0, 10_000),
  llmMaxMs: number('LAB_LLM_MAX_MS', 2000, 0, 10_000),
  /** Espera antes da 2ª e da 3ª tentativa. */
  retryDelaysMs: [number('LAB_RETRY_BASE_MS', 1000, 0, 10_000), number('LAB_RETRY_BASE_MS', 1000, 0, 10_000) * 3],
  maxAttempts: 3,
  /** Sem fila: quanto uma requisição espera por vaga e quantas cabem esperando. */
  directWaitMs: number('LAB_DIRECT_WAIT_MS', 10_000, 1, 60_000),
  directBacklog: number('LAB_DIRECT_BACKLOG', 200, 0, 1000),
  /** 5% das perguntas falham; destas, 1 em cada 5 falha sempre e vai para a DLQ. */
  failureRate: 0.05,
  permanentShare: 0.2,
  /** Reenvios da mesma mensagem, para mostrar a idempotência. */
  duplicateRate: 0.02,
} as const;
