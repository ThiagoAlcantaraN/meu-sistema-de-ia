import React from 'react';
import { ArrowDown } from 'lucide-react';
import { passagens } from '../calculos';
import { FUNIL, NOTA_FUNIL, ORIGEM_METRICAS } from '../conteudo/metricas';
import { Bloco } from './base';

const pct = (v: number) => v.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

export const Funil: React.FC = () => {
  const { taxas, menor, total } = passagens(FUNIL);
  return (
    <Bloco titulo="Funil visual" origem={ORIGEM_METRICAS}>
      <ol className="space-y-1">
        {FUNIL.map((e, i) => (
          <li key={e.nome}>
            {i > 0 && (
              <div className={`my-1 flex items-start gap-2 rounded-md px-2 py-1.5 text-sm ${i === menor ? 'border border-amber-300 bg-amber-50 text-slate-900' : 'text-slate-600'}`}>
                <ArrowDown className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">{pct(taxas[i])}</strong> passaram
                  {i === menor && <span className="block leading-relaxed">A menor passagem. {NOTA_FUNIL}</span>}
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-slate-900">{e.nome}</span>
              <span className="font-mono tabular-nums text-slate-700">{e.pessoas.toLocaleString('pt-BR')}</span>
            </div>
            <div className="mt-1 h-5 rounded bg-slate-100" aria-hidden="true">
              <div className="h-5 rounded bg-blue-700" style={{ width: `${(e.pessoas / FUNIL[0].pessoas) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
      <p className="text-sm text-slate-800">
        Conversão total: <strong className="font-semibold">{pct(total)}</strong>
      </p>
    </Bloco>
  );
};
