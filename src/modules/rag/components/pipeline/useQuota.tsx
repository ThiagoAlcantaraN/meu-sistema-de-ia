import React, { useCallback, useEffect, useState } from 'react';
import { Gauge, Lock } from 'lucide-react';
import { ragApi, type Quota, type QuotaState } from '../../api/ragApi';

/** A cota de quem está vendo; `refresh` depois de cada análise ou rodada. */
export function useQuota(ready: boolean) {
  const [quota, setQuota] = useState<Quota | null>(null);
  const refresh = useCallback(() => {
    ragApi.quota().then(setQuota).catch(() => setQuota(null));
  }, []);
  useEffect(() => {
    if (ready) refresh();
  }, [ready, refresh]);
  return { quota, refresh };
}

/** Uma linha que diz quanto ainda dá para fazer, ou por que acabou. */
export const QuotaNote: React.FC<{ state: QuotaState | undefined }> = ({ state }) =>
  state ? (
    <p className={`inline-flex items-center gap-1.5 text-[11px] ${state.allowed ? 'text-slate-500' : 'font-medium text-amber-800'}`}>
      {state.allowed ? <Gauge className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {state.message}
    </p>
  ) : null;
