import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AbaProps } from '../ConteudoDaAba';
import { Bloco, BOTAO, FOCO, Parte, Selo } from '../componentes/base';
import { ABERTURA, CICLO, DEPOIS_DAS_PERGUNTAS, DESTAQUE, PERGUNTAS } from '../conteudo/visaoGeral';
import { ABAS } from '../tipos';

export const VisaoGeral: React.FC<AbaProps> = ({ onIr }) => {
  const [indice, setIndice] = useState(0);
  const atual = CICLO[indice];

  return (
    <>
      <p className="max-w-3xl text-sm leading-relaxed text-slate-700">{ABERTURA}</p>

      <Bloco titulo="Ciclo de produto">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {CICLO.map((c, i) => (
            <li key={c.etapa}>
              <button
                type="button"
                aria-pressed={i === indice}
                onClick={() => setIndice(i)}
                className={`flex h-full w-full items-center gap-2 rounded-md border px-3 py-2.5 text-left text-sm font-medium transition-colors ${FOCO} ${
                  i === indice ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span className={`font-mono text-xs ${i === indice ? 'text-slate-300' : 'text-slate-500'}`}>{i + 1}</span>
                {c.etapa}
              </button>
            </li>
          ))}
        </ol>
        <div aria-live="polite" className="grid items-end gap-4 rounded-md bg-slate-50 p-4 md:grid-cols-[1fr_1fr_auto]">
          <Parte titulo="Pergunta que responde">{atual.pergunta}</Parte>
          <Parte titulo="O que sai">{atual.sai}</Parte>
          <button type="button" className={`${BOTAO} justify-self-start`} onClick={() => onIr({ aba: atual.aba, caseId: null })}>
            Ver {ABAS.find((a) => a.id === atual.aba)!.titulo}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </Bloco>

      <Bloco titulo="Três perguntas antes de construir">
        <ul className="grid gap-2 sm:grid-cols-3">
          {PERGUNTAS.map((p) => (
            <li key={p} className="rounded-md border border-slate-200 bg-slate-50/60 p-3 text-sm font-medium text-slate-900">
              {p}
            </li>
          ))}
        </ul>
        <p className="text-sm leading-relaxed text-slate-700">{DEPOIS_DAS_PERGUNTAS}</p>
      </Bloco>

      <section className="flex flex-col gap-4 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="min-w-0 flex-1 space-y-1">
          <Selo origem={DESTAQUE.origem} />
          <p className="text-sm leading-relaxed text-slate-800">
            <strong className="mr-1.5 text-2xl font-semibold text-slate-900">{DESTAQUE.numero}</strong>
            {DESTAQUE.texto}
          </p>
        </div>
        <button type="button" className={`${BOTAO} self-start sm:self-center`} onClick={() => onIr({ aba: 'cases', caseId: DESTAQUE.caseId })}>
          Ver o case
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </section>
    </>
  );
};
