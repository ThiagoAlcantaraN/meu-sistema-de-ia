import React from 'react';

interface StageSectionProps {
  step: string;
  title: string;
  description: React.ReactNode;
  children?: React.ReactNode;
  aside?: React.ReactNode;
}

/** Bloco numerado de uma etapa da pipeline (ex.: 2.1 Divisão em chunks). */
export const StageSection: React.FC<StageSectionProps> = ({ step, title, description, children, aside }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="font-mono text-[11px] font-semibold text-blue-700">{step}</p>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-slate-500">{description}</p>
      </div>
      {aside}
    </header>
    {children && <div className="mt-4">{children}</div>}
  </section>
);
