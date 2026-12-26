import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, Radio } from 'lucide-react';
import { groupRounds, itemEnd, itemStart, positionAt, timeIn, type EngineItem, type PhaseKind, type Round } from '../../engine/queueRounds';

export interface Lane {
  id: string;
  label: string;
  caption: string;
  tone: 'wait' | 'work' | 'prepare' | 'done' | 'bad';
}

interface QueueEngineProps {
  items: EngineItem[];
  lanes: Lane[];
  /** Diferença entre o relógio do servidor e o do navegador. */
  offset: number;
  /** Como chamar os itens: "documento", "pergunta". */
  noun: { one: string; many: string };
  empty: string;
}

const LANE_TONE: Record<Lane['tone'], string> = {
  wait: 'border-amber-300 bg-amber-50',
  work: 'border-blue-300 bg-blue-50',
  prepare: 'border-slate-300 bg-slate-50',
  done: 'border-emerald-300 bg-emerald-50',
  bad: 'border-rose-300 bg-rose-50',
};
const BAR: Record<PhaseKind, string> = { wait: 'bg-amber-400', work: 'bg-blue-600', prepare: 'bg-slate-400' };
const FINAL_TEXT = { ok: 'text-emerald-800', cache: 'text-emerald-800', bad: 'text-rose-800' } as const;

const seconds = (ms: number) => `${(Math.max(0, ms) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
const clock = (ms: number) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Em quanto tempo o replay passa a rodada inteira: devagar o bastante para explicar. */
const replayMs = (round: Round) => Math.min(30_000, Math.max(12_000, (round.end - round.start) * 2));

/**
 * O motor da fila: cada item é um cartão que anda pelas raias. Ao vivo quando há
 * trabalho; depois, dá para rever qualquer rodada, parar e voltar no tempo.
 */
export const QueueEngine: React.FC<QueueEngineProps> = ({ items, lanes, offset, noun, empty }) => {
  const now = () => Date.now() + offset;
  const rounds = useMemo(() => groupRounds(items, Date.now() + offset), [items, offset]);
  const [chosen, setChosen] = useState<string | null>(null);
  const round = rounds.find((r) => r.key === chosen) ?? rounds[0] ?? null;
  const live = Boolean(round?.items.some((i) => !i.final));

  /** Instante do replay; null mostra o ao vivo ou o fim da rodada. */
  const [at, setAt] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [, repaint] = useState(0);

  useEffect(() => {
    if (!live || at !== null) return;
    const timer = setInterval(() => repaint((n) => n + 1), 100);
    return () => clearInterval(timer);
  }, [live, at]);

  const roundStart = round?.start ?? 0;
  const roundEnd = round?.end ?? 0;
  const speed = round ? (roundEnd - roundStart) / replayMs(round) : 1;
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const elapsed = time - last;
      last = time;
      setAt((t) => Math.min(roundEnd, (t ?? roundStart) + elapsed * speed));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, roundStart, roundEnd, speed]);
  useEffect(() => {
    if (playing && at !== null && at >= roundEnd) setPlaying(false);
  }, [playing, at, roundEnd]);

  if (!round) return <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-600">{empty}</p>;

  const end = live ? now() : round.end;
  const t = at ?? end;
  const span = Math.max(1, end - round.start);
  const share = (ms: number) => `${Math.min(100, Math.max(0, ((ms - round.start) / span) * 100))}%`;
  const placed = round.items.flatMap((item) => {
    const position = positionAt(item, t);
    return position ? [{ item, position }] : [];
  });

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {live && at === null ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
            <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" /> Ao vivo
          </span>
        ) : (
          <button
            type="button"
            disabled={live}
            onClick={() => {
              if (!playing && (at === null || at >= round.end)) setAt(round.start);
              setPlaying(!playing);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Pausar' : at !== null && at < round.end ? 'Continuar' : 'Rever passo a passo'}
          </button>
        )}
        <label className="min-w-0 text-[11px] text-slate-600">
          <span className="sr-only">Rodada</span>
          <select
            value={round.key}
            onChange={(e) => {
              setChosen(e.target.value === rounds[0].key ? null : e.target.value);
              setAt(null);
              setPlaying(false);
            }}
            className="max-w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {rounds.map((r) => (
              <option key={r.key} value={r.key}>
                {clock(r.start)} · {r.items.length} {r.items.length === 1 ? noun.one : noun.many}
              </option>
            ))}
          </select>
        </label>
        <span className="ml-auto font-mono text-xs tabular-nums text-slate-700">
          {seconds(t - round.start)} <span className="text-slate-500">de {seconds(end - round.start)}</span>
        </span>
      </div>

      <input
        type="range"
        aria-label="Instante da rodada"
        min={round.start}
        max={end}
        step={10}
        value={t}
        disabled={live}
        onChange={(e) => {
          setPlaying(false);
          setAt(Number(e.target.value));
        }}
        className="mt-2 block w-full accent-slate-900 disabled:opacity-40"
      />

      <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:[grid-template-columns:repeat(var(--lanes),minmax(0,1fr))]" style={{ '--lanes': lanes.length } as React.CSSProperties}>
        {lanes.map((lane) => {
          const here = placed.filter((p) => p.position.lane === lane.id);
          // Na fila, a ordem é a de quem entrou nela primeiro.
          if (lane.tone === 'wait') here.sort((a, b) => a.position.phase!.start - b.position.phase!.start);
          return (
            <section key={lane.id} aria-label={lane.label} className={`rounded-lg sm:min-h-36 border p-2.5 ${LANE_TONE[lane.tone]}`}>
              <h4 className="flex items-baseline justify-between text-xs font-semibold text-slate-900">
                {lane.label} <span className="font-mono text-sm tabular-nums">{here.length}</span>
              </h4>
              <p className="text-[11px] leading-snug text-slate-600">{lane.caption}</p>
              <ul className="mt-2 space-y-1.5">
                {here.map(({ item, position }, i) => (
                  <li key={item.key} className="rounded-md border border-slate-200 bg-white px-2 py-1.5 shadow-xs">
                    <p className="line-clamp-2 text-[11px] font-medium leading-snug text-slate-900">
                      {lane.tone === 'wait' && <span className="mr-1 font-mono text-amber-800">{i + 1}º</span>}
                      {item.title}
                    </p>
                    <p className={`mt-0.5 flex justify-between gap-2 text-[11px] ${position.phase || !item.final ? 'text-slate-600' : FINAL_TEXT[item.final.tone]}`}>
                      <span className="min-w-0">{position.label}</span>
                      <span className="shrink-0 font-mono tabular-nums">
                        {seconds(position.phase ? t - position.phase.start : itemEnd(item, t) - itemStart(item))}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
          <h4 className="text-xs font-semibold text-slate-900">Quanto cada {noun.one} esperou</h4>
          {lanes.some((l) => l.tone === 'prepare') && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" /> antes da fila
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> esperando
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" /> sendo processado
          </span>
        </div>
        <ul className="mt-2 space-y-1.5">
          {round.items.map((item) => {
            const waited = timeIn(item, 'wait', end);
            const worked = timeIn(item, 'work', end);
            return (
              <li key={item.key} className="grid items-center gap-x-3 sm:grid-cols-[minmax(0,14rem)_1fr_11rem]">
                <span className="truncate text-[11px] text-slate-800" title={item.title}>
                  {item.title}
                </span>
                <span className="relative block h-4 overflow-hidden rounded bg-slate-100">
                  {item.phases.map((p, i) => (
                    <span
                      key={i}
                      title={`${p.label}: ${seconds((p.end ?? end) - p.start)}${p.note ? `. ${p.note}` : ''}`}
                      className={`absolute inset-y-0 min-w-px border-r border-white ${BAR[p.kind]}`}
                      style={{ left: share(p.start), width: `${(((p.end ?? end) - p.start) / span) * 100}%` }}
                    />
                  ))}
                  {at !== null && <span className="absolute inset-y-0 w-0.5 bg-slate-900" style={{ left: share(t) }} />}
                </span>
                <span className="text-[11px] tabular-nums text-slate-600">
                  {item.final?.tone === 'cache' ? 'cache: não entrou na fila' : `esperou ${seconds(waited)}, levou ${seconds(worked)}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
