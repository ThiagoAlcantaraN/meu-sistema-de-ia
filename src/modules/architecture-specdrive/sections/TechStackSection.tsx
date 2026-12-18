import React from 'react';
import { TECH_STACK } from '../architectureData';

/** Stack tecnológica agrupada por camada, com o motivo de cada escolha. */
export const TechStackSection: React.FC = () => (
  <section className="space-y-3">
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
      <h2 className="text-sm font-semibold text-slate-900">04. Stack tecnológica</h2>
      <span className="text-xs text-slate-500">O que escolhi e por quê</span>
    </div>

    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {TECH_STACK.map((layer) => (
        <div key={layer.layer} className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="mb-2.5 text-xs font-semibold text-slate-900">{layer.layer}</h3>
          <dl className="space-y-2">
            {layer.items.map((item) => (
              <div key={item.name}>
                <dt className="font-mono text-[11px] font-semibold text-blue-700">{item.name}</dt>
                <dd className="text-[11px] leading-relaxed text-slate-600">{item.why}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  </section>
);
