import { studyToken } from '../study/studyApi';
import type { Round } from './engine/scoring';

export interface Estimate {
  model: string;
  calls: number;
  testCount: number;
  trainCount: number;
  inputTokens: number;
  maxCostUsd: number;
}

/** Erro com o status HTTP, para a tela saber quando o login expirou (401). */
export class FineTuningApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function post<T>(path: string, jsonl: string): Promise<T> {
  const res = await fetch(`/api/fine-tuning/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studyToken.get() ?? ''}` },
    body: JSON.stringify({ jsonl }),
  });
  // A API só responde JSON: HTML é a página do Azure enquanto o servidor inicia.
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new FineTuningApiError('O servidor está iniciando. Tente de novo em um minuto.', res.status);
  }
  const data = await res.json();
  if (!res.ok) throw new FineTuningApiError(data.error || `O servidor respondeu ${res.status}.`, res.status);
  return data as T;
}

export const fineTuningApi = {
  estimate: (jsonl: string) => post<Estimate>('estimate', jsonl),
  compare: (jsonl: string) => post<Round>('compare', jsonl),
};
