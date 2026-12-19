import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface PipelineStage<Id extends string = string> {
  id: Id;
  label: string;
  /** Resumo curto que aparece embaixo do nome da etapa. */
  caption: string;
  Icon: LucideIcon;
}

interface PipelineStepperProps<Id extends string> {
  stages: PipelineStage<Id>[];
  activeId: Id;
  onSelect: (id: Id) => void;
}

/**
 * Trilha da pipeline: uma bolinha por etapa, ligadas por uma linha. A etapa
 * aberta fica destacada e as anteriores aparecem como já percorridas.
 */
export function PipelineStepper<Id extends string>({ stages, activeId, onSelect }: PipelineStepperProps<Id>) {
  const activeIndex = stages.findIndex((s) => s.id === activeId);

  return (
    <nav aria-label="Etapas da pipeline de RAG" className="rounded-xl border border-slate-200 bg-white px-4 py-5 sm:px-6">
      <ol className="flex items-start">
        {stages.map((stage, index) => {
          const isActive = index === activeIndex;
          const isPast = index < activeIndex;
          const isLast = index === stages.length - 1;
          return (
            <li key={stage.id} className={`flex items-start ${isLast ? '' : 'flex-1'}`}>
              <button
                type="button"
                onClick={() => onSelect(stage.id)}
                aria-current={isActive ? 'step' : undefined}
                className="group relative z-10 flex w-9 shrink-0 flex-col items-center text-center focus:outline-none sm:w-20 xl:w-28"
              >
                <span
                  className={`relative flex h-9 w-9 items-center sm:h-14 sm:w-14 justify-center rounded-full border-2 transition-all group-focus-visible:ring-4 group-focus-visible:ring-blue-200 ${
                    isActive
                      ? 'border-blue-600 bg-blue-600 text-white shadow-lg shadow-blue-600/25 ring-4 ring-blue-100'
                      : isPast
                        ? 'border-blue-600 bg-white text-blue-600 group-hover:bg-blue-50'
                        : 'border-slate-300 bg-white text-slate-400 group-hover:border-slate-400 group-hover:text-slate-600'
                  }`}
                >
                  <stage.Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                  <span
                    className={`absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-semibold ring-2 ring-white ${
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
                  className={`-mx-px mt-[17px] h-0.5 flex-1 rounded-full sm:-mx-[13px] sm:mt-7 xl:-mx-[29px] transition-colors ${isPast ? 'bg-blue-600' : 'bg-slate-200'}`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
