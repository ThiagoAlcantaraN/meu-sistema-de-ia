import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface PipelineStage<Id extends string = string> {
  id: Id;
  label: string;
  /** Resumo curto que aparece embaixo do nome da etapa. */
  caption: string;
  Icon: LucideIcon;
}

/** Uma parada entre as etapas: fila ou cache. Fica embaixo da trilha, no ponto em que o dado passa por ela. */
export interface PipelineStation<Id extends string = string> extends PipelineStage<Id> {
  tone: 'queue' | 'cache';
  /** Centro da caixa, contado em etapas a partir da primeira (0,5 = entre a 1 e a 2). */
  center: number;
  /** Onde a seta encontra a trilha, e para que lado ela aponta. */
  arrow: { at: number; direction: 'down' | 'up'; fromLine?: boolean };
  /** A seta para a parada seguinte. */
  next?: boolean;
  /** Quantos estão nela agora. */
  count?: number;
}

interface PipelineStepperProps<Id extends string> {
  stages: PipelineStage<Id>[];
  stations: PipelineStation<Id>[];
  activeId: Id;
  /** Até onde a trilha aparece percorrida, quando a parada aberta é uma estação. */
  progress: number;
  onSelect: (id: Id) => void;
}

const STATION_TONE = {
  queue: { box: 'border-amber-700/60 bg-amber-50 text-amber-950 hover:bg-amber-100', active: 'border-amber-800 bg-amber-100 text-amber-950 ring-4 ring-amber-200', caption: 'text-amber-900' },
  cache: { box: 'border-emerald-700/60 bg-emerald-50 text-emerald-950 hover:bg-emerald-100', active: 'border-emerald-800 bg-emerald-100 text-emerald-950 ring-4 ring-emerald-200', caption: 'text-emerald-900' },
} as const;

const Head: React.FC<{ className: string }> = ({ className }) => (
  <span aria-hidden="true" className={`absolute h-2 w-2 rotate-45 border-slate-500 ${className}`} />
);

/**
 * Trilha da pipeline: uma bolinha por etapa, ligadas por uma linha, e as filas e o
 * cache embaixo, nos pontos em que entram. A etapa aberta fica destacada e as
 * anteriores aparecem como já percorridas.
 */
export function PipelineStepper<Id extends string>({ stages, stations, activeId, progress, onSelect }: PipelineStepperProps<Id>) {
  /** Posição horizontal na trilha. --w é a largura de cada etapa, a mesma dos botões. */
  const x = (n: number) => `calc(var(--w) / 2 + (100% - var(--w)) * ${n / (stages.length - 1)})`;

  return (
    <nav
      aria-label="Etapas da pipeline de RAG"
      className="@container rounded-xl border border-slate-200 bg-white px-4 py-5 [--w:1.75rem] sm:px-6 sm:[--w:5rem] xl:[--w:7rem]"
    >
      <div className="relative">
        {stations
          .filter((s) => s.arrow.fromLine)
          .map((s) => (
            <span key={s.id} aria-hidden="true" className="absolute bottom-0 top-7 hidden w-px bg-slate-500 sm:block" style={{ left: x(s.arrow.at) }} />
          ))}
        <ol className="flex items-start">
          {stages.map((stage, index) => {
            const isActive = stage.id === activeId;
            const isPast = !isActive && index <= progress;
            const isLast = index === stages.length - 1;
            return (
              <li key={stage.id} className={`flex items-start ${isLast ? '' : 'flex-1'}`}>
                <button
                  type="button"
                  onClick={() => onSelect(stage.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className="group relative z-10 flex w-(--w) shrink-0 flex-col items-center text-center focus:outline-none"
                >
                  <span
                    className={`relative flex h-7 w-7 items-center sm:h-14 sm:w-14 justify-center rounded-full border-2 transition-all group-focus-visible:ring-4 group-focus-visible:ring-blue-200 ${
                      isActive
                        ? 'border-blue-600 bg-blue-600 text-white shadow-lg shadow-blue-600/25 ring-4 ring-blue-100'
                        : isPast
                          ? 'border-blue-600 bg-white text-blue-600 group-hover:bg-blue-50'
                          : 'border-slate-300 bg-white text-slate-400 group-hover:border-slate-400 group-hover:text-slate-600'
                    }`}
                  >
                    <stage.Icon className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden="true" />
                    <span
                      className={`absolute -right-1 -top-1.5 flex h-4 w-4 items-center sm:-top-1 sm:h-5 sm:w-5 justify-center rounded-full font-mono text-[10px] font-semibold ring-2 ring-white ${
                        isActive || isPast ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {index + 1}
                    </span>
                  </span>
                  {/* No celular só cabe o nome da etapa aberta; os outros ficam para o leitor de tela. */}
                  <span
                    className={`mt-2 text-[10px] font-semibold leading-tight sm:text-[11px] xl:text-sm ${
                      isActive ? 'whitespace-nowrap text-slate-900 sm:whitespace-normal' : 'text-slate-600 max-sm:sr-only'
                    }`}
                  >
                    {stage.label}
                  </span>
                  <span className="mt-0.5 hidden text-[11px] leading-snug text-slate-500 xl:block">{stage.caption}</span>
                </button>

                {/* Linha que liga esta etapa à próxima */}
                {!isLast && (
                  <span
                    aria-hidden="true"
                    className={`-mx-px mt-[13px] h-0.5 flex-1 rounded-full sm:-mx-[13px] sm:mt-7 xl:-mx-[29px] transition-colors ${index < progress ? 'bg-blue-600' : 'bg-slate-200'}`}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Setas entre a trilha e as paradas */}
      <div aria-hidden="true" className="relative hidden h-7 sm:block">
        {stations.map((s) => (
          <span key={s.id} className="absolute inset-y-0 w-px bg-slate-500" style={{ left: x(s.arrow.at), top: s.arrow.fromLine ? 0 : 6 }}>
            {s.arrow.direction === 'down' ? <Head className="-left-[3.5px] bottom-px border-b border-r" /> : <Head className="-left-[3.5px] top-px border-l border-t" />}
          </span>
        ))}
      </div>

      <ul className="mt-4 grid gap-2 sm:relative sm:mt-0 sm:block sm:h-16">
        {stations.map((s, i) => {
          const tone = STATION_TONE[s.tone];
          const next = stations[i + 1];
          return (
            <React.Fragment key={s.id}>
              <li
                className="sm:absolute sm:inset-y-0 sm:-translate-x-1/2"
                style={{ left: x(s.center) }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(s.id)}
                  aria-current={s.id === activeId ? 'step' : undefined}
                  className={`relative flex h-full w-full flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 sm:w-[clamp(6.25rem,14cqw,11rem)] ${
                    s.id === activeId ? tone.active : tone.box
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold xl:text-sm">
                    <s.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {s.label}
                  </span>
                  <span className={`mt-0.5 text-[11px] leading-tight ${tone.caption}`}>{s.caption}</span>
                  {Boolean(s.count) && (
                    <span className="absolute -right-2 -top-2 rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white ring-2 ring-white">
                      {s.count} agora
                    </span>
                  )}
                </button>
              </li>
              {s.next && next && (
                <li
                  aria-hidden="true"
                  className="absolute top-1/2 hidden h-px bg-slate-500 sm:block"
                  style={{
                    left: `calc(${x(s.center)} + clamp(6.25rem, 14cqw, 11rem) / 2)`,
                    right: `calc(100% - ${x(next.center)} + clamp(6.25rem, 14cqw, 11rem) / 2)`,
                  }}
                >
                  <Head className="-top-[3.5px] right-px border-r border-t" />
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ul>
    </nav>
  );
}
