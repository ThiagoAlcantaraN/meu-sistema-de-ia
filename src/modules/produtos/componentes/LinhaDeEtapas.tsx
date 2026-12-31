import React from 'react';
import { ChevronRight } from 'lucide-react';
import { DOWNSTREAM, UPSTREAM } from '../conteudo/workflow';
import { ETAPAS, type EtapaId } from '../tipos';
import { FOCO } from './base';
import { andarComTeclado } from './teclado';

const Dica: React.FC<{ id: string; lado?: string; children: React.ReactNode }> = ({ id, lado = 'left-0', children }) => (
  <span
    id={id}
    role="tooltip"
    className={`pointer-events-none invisible absolute top-full z-20 mt-1 w-64 rounded-md bg-slate-900 px-3 py-2 text-left text-xs font-normal leading-relaxed text-white opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${lado}`}
  >
    {children}
  </span>
);

const FAIXA = 'flex items-center gap-2 border-t-2 pt-1 text-xs font-semibold';

interface LinhaDeEtapasProps {
  etapa: EtapaId;
  onTrocar: (etapa: EtapaId) => void;
  onAbrirUpstream: () => void;
}

/** O caminho inteiro em uma linha. No celular, vira uma lista de duas colunas. */
export const LinhaDeEtapas: React.FC<LinhaDeEtapasProps> = ({ etapa, onTrocar, onAbrirUpstream }) => (
  <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-7">
      <div className={`${FAIXA} border-blue-600 lg:col-span-6`}>
        <span className="group relative">
          <a
            href="/produtos?aba=upstream"
            aria-describedby="dica-upstream"
            onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              onAbrirUpstream();
            }}
            className={`rounded text-blue-700 underline underline-offset-2 hover:text-blue-900 ${FOCO}`}
          >
            Upstream
          </a>
          <Dica id="dica-upstream">{UPSTREAM}</Dica>
        </span>
        <span className="font-normal text-slate-500 lg:hidden">etapas 1 a 6</span>
      </div>
      <div className={`${FAIXA} border-emerald-600`}>
        <span className="group relative">
          <span tabIndex={0} aria-describedby="dica-downstream" className={`cursor-help rounded text-emerald-800 ${FOCO}`}>
            Downstream
          </span>
          <Dica id="dica-downstream" lado="right-0">
            {DOWNSTREAM}
          </Dica>
        </span>
        <span className="font-normal text-slate-500 lg:hidden">etapa 7</span>
      </div>
    </div>
    <div role="tablist" aria-label="Etapas do workflow" onKeyDown={(event) => andarComTeclado(event, ETAPAS, etapa, onTrocar)} className="grid grid-cols-2 gap-1.5 lg:grid-cols-7 lg:gap-2">
      {ETAPAS.map((e, i) => {
        const ativa = e.id === etapa;
        return (
          <button
            key={e.id}
            type="button"
            role="tab"
            id={`etapa-aba-${e.id}`}
            aria-selected={ativa}
            aria-controls="etapa-painel"
            tabIndex={ativa ? 0 : -1}
            onClick={() => onTrocar(e.id)}
            className={`relative flex min-w-0 items-center gap-2 rounded-md border px-2 py-2 text-left text-xs font-medium transition-colors ${FOCO} ${
              ativa ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
            }`}
          >
            <span
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-2xs font-semibold ${ativa ? 'bg-white text-slate-900' : 'bg-slate-100 text-slate-700'}`}
            >
              {i + 1}
            </span>
            {e.nome}
            {i > 0 && <ChevronRight className="absolute -left-[13px] hidden h-4 w-4 text-slate-400 lg:block" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  </div>
);
