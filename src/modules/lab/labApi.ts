import { useEffect, useState } from 'react';
import type { LabOptions, LabState, LabStatus } from '../../shared/types/lab';
import { studyToken } from '../study/studyApi';

export class LabApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${studyToken.get() ?? ''}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api/lab${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new LabApiError(data.error || `O servidor respondeu ${res.status}.`, res.status);
  return data as T;
}

export const labApi = {
  status: () => request<LabStatus>('/status'),
  state: () => request<LabState>('/state'),
  start: (options: LabOptions) => request<{ id: string }>('/simulations', options),
  documentChanged: (id: string) => request<{ removed: number }>(`/documents/${encodeURIComponent(id)}/changed`, {}),
  clearCache: () => request<{ cleared: true }>('/cache/clear', {}),
  stop: () => request<{ stopped: boolean }>('/stop', {}),
};

/** O servidor decide se esta conta vê o laboratório; aqui só se esconde o menu de quem não pode. */
export function useLabStatus(unlocked: boolean): LabStatus | null {
  const [status, setStatus] = useState<LabStatus | null>(null);
  useEffect(() => {
    setStatus(null);
    if (!unlocked) return;
    let alive = true;
    labApi
      .status()
      .then((s) => alive && setStatus(s))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [unlocked]);
  return status;
}
