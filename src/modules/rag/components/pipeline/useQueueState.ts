import { useCallback, useEffect, useRef, useState } from 'react';

const BUSY_MS = 400;
const IDLE_MS = 6000;

/**
 * Acompanha uma fila do servidor. Com a tela aberta, pergunta de vez em quando;
 * com trabalho andando, várias vezes por segundo. `offset` acerta o relógio do
 * navegador pelo do servidor, para os tempos na tela baterem.
 */
export function useQueueState<T extends { now: string }>(load: () => Promise<T>, options: { enabled: boolean; open: boolean; busy: (state: T) => boolean }) {
  const [state, setState] = useState<T | null>(null);
  const [offset, setOffset] = useState(0);
  const latest = useRef(options);
  latest.current = options;

  const refresh = useCallback(async () => {
    const next = await load();
    setOffset(Date.parse(next.now) - Date.now());
    setState(next);
    return next;
  }, [load]);

  const { enabled, open } = options;
  const busy = state ? options.busy(state) : false;
  useEffect(() => {
    if (!enabled || (!open && !busy)) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const next = document.hidden ? null : await refresh().catch(() => null);
      if (alive) timer = setTimeout(tick, next && latest.current.busy(next) ? BUSY_MS : IDLE_MS);
    };
    void tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [enabled, open, busy, refresh]);

  return { state, offset, busy, refresh };
}
