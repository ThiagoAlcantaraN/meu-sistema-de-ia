import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { AbaProps } from '../ConteudoDaAba';
import { Bloco, BOTAO, Lista, Parte } from '../componentes/base';
import { COLUNAS, CONDUCAO, LINK_TAREFAS, MUDANCA, NOTA_COLUNAS, OKR, ORIGEM_ROADMAP, VISAO } from '../conteudo/roadmap';

const COR_CERTEZA: Record<string, string> = {
  alta: 'bg-blue-700 text-white',
  média: 'bg-blue-100 text-blue-900',
  baixa: 'border border-dashed border-slate-400 text-slate-600',
};

export const Roadmap: React.FC<AbaProps> = ({ onAbrirModulo }) => (
  <>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4">
      <p className="min-w-0 flex-1 basis-60 text-sm text-slate-800">{LINK_TAREFAS}</p>
      <button type="button" className={BOTAO} onClick={() => onAbrirModulo('tasks')}>
        Abrir Gestão de tarefas
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>

    <Bloco titulo="Visão do produto" origem={ORIGEM_ROADMAP}>
      <blockquote className="border-l-4 border-slate-300 pl-3 text-sm leading-relaxed text-slate-800">{VISAO}</blockquote>
    </Bloco>

    <Bloco titulo="Roadmap Agora, Próximo, Depois" origem={ORIGEM_ROADMAP}>
      <div className="grid gap-3 lg:grid-cols-3">
        {COLUNAS.map((c) => (
          <section key={c.titulo} className="min-w-0 space-y-2 rounded-md bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">{c.titulo}</h3>
              <span className={`rounded px-2 py-0.5 text-2xs font-medium ${COR_CERTEZA[c.certeza]}`}>certeza {c.certeza}</span>
            </div>
            {c.itens.map((i) => (
              <div key={i.resultado} className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
                <Parte titulo="Resultado">
                  <strong className="font-semibold text-slate-900">{i.resultado}</strong>
                </Parte>
                <Parte titulo="Iniciativa">{i.iniciativa}</Parte>
                <Parte titulo="Métrica">{i.metrica}</Parte>
              </div>
            ))}
          </section>
        ))}
      </div>
      <p className="text-sm text-slate-600">{NOTA_COLUNAS}</p>
    </Bloco>

    <Bloco titulo="OKR" origem={ORIGEM_ROADMAP}>
      <Parte titulo="Objetivo">
        <strong className="font-semibold text-slate-900">{OKR.objetivo}</strong>
      </Parte>
      <ol className="grid gap-2 md:grid-cols-3">
        {OKR.resultados.map((r, i) => (
          <li key={r} className="rounded-md border border-slate-200 p-3">
            <Parte titulo={`Resultado-chave ${i + 1}`}>{r}</Parte>
          </li>
        ))}
      </ol>
      <p className="text-sm text-slate-600">{OKR.nota}</p>
    </Bloco>

    <Bloco titulo="Como conduzir o roadmap" origem={ORIGEM_ROADMAP}>
      <ol className="ml-1.5 space-y-4 border-l-2 border-slate-200">
        {CONDUCAO.map((c) => (
          <li key={c.quando} className="relative pl-5 text-sm leading-relaxed">
            <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-blue-700" aria-hidden="true" />
            <strong className="block font-semibold text-slate-900">{c.quando}</strong>
            <span className="text-slate-700">{c.texto}</span>
          </li>
        ))}
      </ol>
    </Bloco>

    <Bloco titulo="Quando o plano muda" origem={ORIGEM_ROADMAP}>
      <Lista itens={MUDANCA} numerada />
    </Bloco>
  </>
);
