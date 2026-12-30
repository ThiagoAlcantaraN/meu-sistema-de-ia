import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Bloco, Lista } from '../componentes/base';
import { CalculadoraAB } from '../componentes/CalculadoraAB';
import { Funil } from '../componentes/Funil';
import { Metodos } from '../componentes/MetodoCard';
import { CONTAR_RESULTADO, METRICAS, ORIGEM_METRICAS, TIPOS_DE_METRICA } from '../conteudo/metricas';

export const Metricas: React.FC<AbaProps> = ({ onIr }) => (
  <>
    <Bloco titulo="Métrica principal e proteções" origem={ORIGEM_METRICAS}>
      <div className="grid gap-3 md:grid-cols-3">
        {TIPOS_DE_METRICA.map((m, i) => (
          <div key={m.titulo} className={`min-w-0 space-y-2 rounded-md border p-3 text-sm leading-relaxed ${i ? 'border-slate-200' : 'border-blue-200 bg-blue-50'}`}>
            <h3 className="text-xs font-semibold text-slate-900">{m.titulo}</h3>
            {m.itens.length === 1 ? <p className="text-slate-800">{m.itens[0]}</p> : <Lista itens={m.itens} />}
            {m.depois && <p className="text-slate-600">{m.depois}</p>}
          </div>
        ))}
      </div>
    </Bloco>

    <Funil />

    <Bloco titulo="Como contar um resultado" origem={ORIGEM_METRICAS}>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CONTAR_RESULTADO.map((c, i) => (
          <li key={c.titulo} className="rounded-md border border-slate-200 p-3 text-sm leading-relaxed">
            <span className="font-mono text-xs text-slate-500">{i + 1}</span>
            <strong className="block font-semibold text-slate-900">{c.titulo}</strong>
            <span className="text-slate-700">{c.texto}</span>
          </li>
        ))}
      </ol>
    </Bloco>

    <CalculadoraAB />
    <Metodos metodos={METRICAS} onAbrirCase={(caseId) => onIr({ aba: 'cases', caseId })} />
  </>
);
