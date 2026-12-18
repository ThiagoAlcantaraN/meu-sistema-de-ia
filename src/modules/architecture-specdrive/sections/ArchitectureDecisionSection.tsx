import React from 'react';
import { Check, CheckCircle2, TriangleAlert, TrendingUp } from 'lucide-react';
import { ARCHITECTURE_ALTERNATIVES, ARCHITECTURE_DECISION as ADR } from '../architectureData';

/** Decisão de estilo arquitetural no formato ADR (Architecture Decision Record). */
export const ArchitectureDecisionSection: React.FC = () => (
  <section className="space-y-3">
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
      <h2 className="text-sm font-semibold text-slate-900">02. Estilo arquitetural</h2>
      <span className="text-xs text-slate-500">Registro de decisão de arquitetura (ADR)</span>
    </div>

    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-900 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-mono text-[11px] text-slate-400">{ADR.id}</div>
          <div className="text-lg font-semibold">{ADR.title}</div>
        </div>
        <span className="inline-flex items-center gap-1 self-start rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 sm:self-center">
          <CheckCircle2 className="h-3 w-3" />
          Decisão {ADR.status.toLowerCase()}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 p-5 text-xs lg:grid-cols-2">
        <div className="space-y-4">
          <div>
            <div className="mb-1 font-semibold text-slate-900">Contexto</div>
            <p className="leading-relaxed text-slate-700">{ADR.context}</p>
          </div>
          <div>
            <div className="mb-1 font-semibold text-slate-900">Decisão</div>
            <p className="leading-relaxed text-slate-700">{ADR.decision}</p>
          </div>
          <div>
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-900">
              <TrendingUp className="h-3.5 w-3.5" /> Quando evoluir para serviços separados
            </div>
            <p className="leading-relaxed text-slate-700">{ADR.evolution}</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <div className="mb-1.5 font-semibold text-slate-900">Por que escolhi assim</div>
            <ul className="space-y-1.5">
              {ADR.reasons.map((reason) => (
                <li key={reason} className="flex items-start gap-2 leading-relaxed text-slate-700">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  {reason}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="mb-1.5 font-semibold text-slate-900">Trade-offs aceitos</div>
            <ul className="space-y-1.5">
              {ADR.tradeoffs.map((tradeoff) => (
                <li key={tradeoff} className="flex items-start gap-2 leading-relaxed text-slate-700">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  {tradeoff}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border-t border-slate-200">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <th className="px-4 py-2.5 font-semibold">Alternativa avaliada</th>
              <th className="px-4 py-2.5 font-semibold">Custo</th>
              <th className="px-4 py-2.5 font-semibold">Complexidade</th>
              <th className="px-4 py-2.5 font-semibold">Adequação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {ARCHITECTURE_ALTERNATIVES.map((alt) => (
              <tr key={alt.option} className={alt.chosen ? 'bg-emerald-50/50' : ''}>
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                  {alt.option}
                  {alt.chosen && (
                    <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                      escolhida
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-700">{alt.cost}</td>
                <td className="px-4 py-3 text-slate-700">{alt.complexity}</td>
                <td className="px-4 py-3 text-slate-700">{alt.fit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </section>
);
