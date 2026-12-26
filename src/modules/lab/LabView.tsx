import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Play, Square } from 'lucide-react';
import { LAB_SIMILARITY, LAB_SIZES, LAB_TTL_SECONDS, LAB_WORKERS, type LabOptions, type LabState, type LabStatus } from '../../shared/types/lab';
import { Panel, inputClass, primaryButton, secondaryButton } from '../study/mentorUi';
import { useStudy } from '../study/StudyAccess';
import { CacheContents, CachePanel } from './CachePanel';
import { LabApiError, labApi } from './labApi';
import { MillionEstimate, QuestionList, QueuePanel, RunComparison } from './LabPanels';
import { int, optionsLabel } from './format';

const POLL_MS = 500;
/** Só um ponto de partida: o preço de verdade depende do modelo e do tamanho da pergunta. */
const DEFAULT_PRICE = 0.05;

function Choice<T extends number>(props: { label: string; options: readonly T[]; value: T; disabled: boolean; onChange: (value: T) => void }) {
  return (
    <fieldset disabled={props.disabled} className="min-w-0">
      <legend className="mb-1 text-xs font-medium text-slate-700">{props.label}</legend>
      <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
        {props.options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={o === props.value}
            onClick={() => props.onChange(o)}
            className={`rounded px-3 py-1.5 text-xs font-medium tabular-nums disabled:cursor-not-allowed disabled:opacity-60 ${
              o === props.value ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {int(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const Toggle: React.FC<{ label: string; on: boolean; disabled: boolean; note?: string; onChange?: (on: boolean) => void }> = (props) => (
  <div>
    <div className="mb-1 text-xs font-medium text-slate-700" aria-hidden="true">
      {props.label}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={props.on}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange?.(!props.on)}
      className="inline-flex h-9 items-center gap-2 text-xs text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${props.on ? 'bg-emerald-600' : 'bg-slate-300'}`}>
        <span className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${props.on ? 'translate-x-4' : ''}`} />
      </span>
      {props.note ?? (props.on ? 'Ligada' : 'Desligada')}
    </button>
  </div>
);

/** Guarda o texto enquanto se digita e só avisa quando o número cabe nos limites. */
const NumberField: React.FC<{ label: string; value: number; min: number; max: number; step: number; disabled?: boolean; onChange: (value: number) => void }> = (props) => {
  const [text, setText] = useState(String(props.value));
  const valid = (raw: string) => raw.trim() !== '' && Number(raw) >= props.min && Number(raw) <= props.max;
  return (
    <label className="text-xs font-medium text-slate-700">
      {props.label}
      <input
        type="number"
        value={text}
        min={props.min}
        max={props.max}
        step={props.step}
        disabled={props.disabled}
        aria-invalid={!valid(text)}
        onChange={(e) => {
          setText(e.target.value);
          if (valid(e.target.value)) props.onChange(Number(e.target.value));
        }}
        onBlur={() => !valid(text) && setText(String(props.value))}
        className={`${inputClass} mt-1 block !w-32 tabular-nums disabled:opacity-60`}
      />
    </label>
  );
};

/** Laboratório de Filas e Cache: a mesma carga com e sem cada uma das duas peças. */
export const LabView: React.FC<{ status: LabStatus }> = ({ status }) => {
  const { lock } = useStudy();
  const { settings } = status;
  const [options, setOptions] = useState<LabOptions>({
    size: 100,
    workers: 3,
    useQueue: true,
    useCache: true,
    spread: false,
    minSimilarity: settings.minSimilarity,
    ttlSeconds: settings.ttlSeconds,
  });
  const [price, setPrice] = useState(DEFAULT_PRICE);
  const [state, setState] = useState<LabState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (err instanceof LabApiError && err.status === 401) lock();
      setError(err instanceof Error ? err.message : 'Algo deu errado.');
    },
    [lock]
  );

  const refresh = useCallback(async () => {
    try {
      setState(await labApi.state());
      setError(null);
    } catch (err) {
      fail(err);
    }
  }, [fail]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = state?.run ?? null;
  const running = run?.status === 'rodando';

  // Enquanto roda, pergunta de novo só depois que a resposta anterior chegou.
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => void refresh(), POLL_MS);
    return () => clearTimeout(timer);
  }, [running, state, error, refresh]);

  const act = async <T,>(action: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    try {
      const result = await action();
      await refresh();
      return result;
    } catch (err) {
      fail(err);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const capacity = options.workers * settings.parallelPerWorker;
  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Laboratório de Filas e Cache</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          O que acontece quando muitas perguntas chegam ao mesmo tempo. A LLM é simulada ({settings.llmMinMs / 1000} a {settings.llmMaxMs / 1000} s por
          resposta): nenhuma API é chamada, nada é cobrado e nada vai para o banco. Só roda neste computador.
        </p>
      </header>

      <Panel title="Simulação" subtitle="A mesma quantidade usa sempre as mesmas perguntas, para a comparação ser justa.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Choice label="Perguntas" options={LAB_SIZES} value={options.size} disabled={running} onChange={(size) => setOptions((o) => ({ ...o, size }))} />
          <Choice label="Workers" options={LAB_WORKERS} value={options.workers} disabled={running} onChange={(workers) => setOptions((o) => ({ ...o, workers }))} />
          <Toggle label="Usar fila" on={options.useQueue} disabled={running} onChange={(useQueue) => setOptions((o) => ({ ...o, useQueue }))} />
          <Toggle label="Usar cache" on={options.useCache} disabled={running} onChange={(useCache) => setOptions((o) => ({ ...o, useCache }))} />
          <Toggle
            label="Chegada"
            on={options.spread}
            disabled={running}
            note={options.spread ? `Espalhada em ${settings.spreadMs / 1000} s` : 'Todas juntas'}
            onChange={(spread) => setOptions((o) => ({ ...o, spread }))}
          />
        </div>
        {options.useCache && (
          <div className="mt-4 flex flex-wrap items-start gap-x-6 gap-y-4">
            <NumberField
              label="Similaridade mínima"
              value={options.minSimilarity}
              {...LAB_SIMILARITY}
              step={0.05}
              disabled={running}
              onChange={(minSimilarity) => setOptions((o) => ({ ...o, minSimilarity }))}
            />
            <NumberField
              label="Validade (segundos)"
              value={options.ttlSeconds}
              {...LAB_TTL_SECONDS}
              step={1}
              disabled={running}
              onChange={(ttlSeconds) => setOptions((o) => ({ ...o, ttlSeconds }))}
            />
            <NumberField label="Preço por chamada (R$)" value={price} min={0} max={100} step={0.01} onChange={setPrice} />
          </div>
        )}
        <p className="mt-3 text-xs text-slate-600">
          {options.useQueue
            ? `Cada worker atende ${settings.parallelPerWorker} perguntas ao mesmo tempo: ${capacity} no total. O resto espera na fila. Falhou, tenta de novo, até ${settings.maxAttempts} vezes; depois vai para a DLQ.`
            : `O processador atende ${capacity} por vez, a mesma capacidade dos workers. Outras ${int(settings.directBacklog)} esperam até ${settings.directWaitMs / 1000} s; o excesso é recusado. Não há nova tentativa.`}{' '}
          {settings.failureRate * 100}% das perguntas são sorteadas para falhar.
        </p>
        {options.useCache && (
          <p className="mt-1 text-xs text-slate-600">
            Antes disso, procura no cache a mesma pergunta e depois uma parecida, que também precisa tratar do mesmo assunto. O cache continua cheio na
            próxima execução; para começar do zero, limpe.
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" disabled={running || busy} onClick={() => void act(() => labApi.start(options))} className={primaryButton}>
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? 'Simulando…' : 'Simular'}
          </button>
          <button type="button" disabled={!running || busy} onClick={() => void act(labApi.stop)} className={secondaryButton}>
            <Square className="h-4 w-4" /> Parar
          </button>
          {error && (
            <span role="alert" className="text-xs text-rose-700">
              {error}
            </span>
          )}
        </div>
      </Panel>

      {run && (
        <Panel
          title={running ? 'Ao vivo' : run.status === 'parada' ? 'Parada antes do fim' : 'Resultado'}
          subtitle={optionsLabel(run.options)}
        >
          <div className="space-y-3">
            <QueuePanel run={run} />
            <MillionEstimate run={run} />
          </div>
        </Panel>
      )}

      {run?.options.useCache && (
        <Panel title="Cache" subtitle={run.cachedAtStart ? `Começou com ${int(run.cachedAtStart)} respostas prontas.` : 'Começou vazio.'}>
          <CachePanel run={run} price={price} />
        </Panel>
      )}

      {state && (
        <Panel title="Guardado no cache" subtitle={`${int(state.cache.answers)} respostas agora.`}>
          <CacheContents
            cache={state.cache}
            busy={busy}
            onDocumentChanged={async (id) => (await act(() => labApi.documentChanged(id)))?.removed ?? null}
            onClear={() => act(labApi.clearCache)}
          />
        </Panel>
      )}

      <Panel title="Comparação" subtitle="As últimas execuções, da mais nova para a mais antiga. Somem quando o servidor para.">
        <RunComparison runs={state?.history ?? []} price={price} />
      </Panel>

      {run && state && state.deadLetters.length > 0 && (
        <Panel title="DLQ" subtitle={`Falharam nas ${settings.maxAttempts} tentativas e ficaram separadas, sem travar as outras.`}>
          <QuestionList questions={state.deadLetters} empty="" />
        </Panel>
      )}

      {run && state && (
        <Panel title="Perguntas" subtitle={`As ${state.questions.length} que mudaram por último. A etiqueta diz de onde veio a resposta.`}>
          <QuestionList questions={state.questions} empty="Nenhuma pergunta ainda." />
        </Panel>
      )}
    </div>
  );
};
