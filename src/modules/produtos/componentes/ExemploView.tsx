import React from 'react';
import type { Exemplo } from '../tipos';
import { Lista, Tabela } from './base';

/** Desenha um exemplo na forma que o conteúdo pede. */
export const ExemploView: React.FC<{ exemplo: Exemplo }> = ({ exemplo: e }) => {
  switch (e.tipo) {
    case 'texto':
      return <p>{e.texto}</p>;
    case 'lista':
      return <Lista itens={e.itens} numerada={e.numerada} />;
    case 'pares':
      return (
        <dl className="divide-y divide-slate-100 rounded-md border border-slate-200">
          {e.itens.map((item) => (
            <div key={item.rotulo} className="grid gap-x-4 px-3 py-2 sm:grid-cols-[180px_1fr]">
              <dt className="font-medium text-slate-900">{item.rotulo}</dt>
              <dd className="text-slate-700">{item.texto}</dd>
            </div>
          ))}
        </dl>
      );
    case 'colunas':
      return (
        <div className="grid gap-3 md:grid-cols-2">
          {e.colunas.map((c) => (
            <div
              key={c.titulo}
              className={`min-w-0 space-y-2 rounded-md border p-3 ${
                c.tom === 'bom' ? 'border-emerald-200 bg-emerald-50/50' : c.tom === 'ruim' ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900">{c.titulo}</div>
              {c.itens.length === 1 ? <p>{c.itens[0]}</p> : <Lista itens={c.itens} numerada={c.numerada} />}
              {c.depois && <p className="text-slate-600">{c.depois}</p>}
            </div>
          ))}
        </div>
      );
    case 'tabela':
      return <Tabela rotulo="Exemplo" cabecalho={e.cabecalho} linhas={e.linhas} />;
    case 'arvore':
      return (
        <div>
          <div className="mx-auto max-w-md rounded-md bg-slate-900 px-3 py-2 text-center text-white">
            <span className="block text-2xs text-slate-300">Resultado</span>
            {e.resultado}
          </div>
          <div className="mx-auto h-4 w-px bg-slate-300" aria-hidden="true" />
          <ul className="grid gap-4 border-t border-slate-300 pt-4 md:grid-cols-3">
            {e.dores.map((d) => (
              <li key={d.dor} className="min-w-0">
                <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-blue-950">
                  <span className="block text-2xs text-blue-800">Dor</span>
                  {d.dor}
                </div>
                <ul className="ml-3 space-y-2 border-l border-slate-300 pl-3 pt-2">
                  {d.solucoes.map((s) => (
                    <li key={s.solucao} className="rounded-md border border-slate-200 px-3 py-2">
                      <span className="block text-2xs text-slate-500">Solução</span>
                      {s.solucao}
                      <span className="mt-1.5 block text-2xs text-slate-500">Teste</span>
                      <span className="text-slate-600">{s.teste}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'escada':
      return (
        <ol className="grid gap-3 md:grid-cols-4 md:items-end">
          {e.degraus.map((d, i) => (
            <li
              key={d.titulo}
              className={`rounded-md border border-blue-200 bg-blue-50 p-3 ${['md:min-h-32', 'md:min-h-44', 'md:min-h-56', 'md:min-h-68'][i]}`}
            >
              <span className="block text-2xs font-semibold text-blue-800">Etapa {i + 1}</span>
              <span className="font-medium text-slate-900">{d.titulo}</span>
              {d.avanca && <span className="mt-1 block text-slate-600">{d.avanca}</span>}
            </li>
          ))}
        </ol>
      );
    case 'matriz':
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          {e.quadrantes.map((q, i) => (
            <div key={q.titulo} className={`rounded-md border p-3 ${i === 0 ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-slate-50/60'}`}>
              <div className="text-2xs text-slate-500">{q.eixos}</div>
              <div className="font-semibold text-slate-900">{q.titulo}</div>
              <div className="text-slate-700">{q.texto}</div>
            </div>
          ))}
        </div>
      );
    case 'regua':
      return (
        <div>
          <div className="mb-1 flex justify-between text-2xs text-slate-500">
            <span>{e.de}</span>
            <span className="text-right">{e.ate}</span>
          </div>
          <div className="mb-3 h-2 rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500" aria-hidden="true" />
          <ol className="grid gap-3 md:grid-cols-4">
            {e.pontos.map((p) => (
              <li key={p.titulo} className="rounded-md border border-slate-200 p-3">
                <span className="block font-semibold text-slate-900">{p.titulo}</span>
                <span className="text-slate-700">{p.texto}</span>
              </li>
            ))}
          </ol>
        </div>
      );
  }
};
