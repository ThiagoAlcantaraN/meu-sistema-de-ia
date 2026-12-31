import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { COLUNAS, COMPROMISSO, DESCARTADOS, type Cartao } from '../conteudo/upstream';
import { BOTAO, FOCO, Parte } from './base';

const CARTOES = COLUNAS.flatMap((c) => c.cartoes);

const Detalhe: React.FC<{ cartao: Cartao; onVerCard: () => void }> = ({ cartao, onVerCard }) => (
  <div className="space-y-3">
    <Parte titulo="O que falta">{cartao.falta}</Parte>
    <Parte titulo="Próximo passo">{cartao.proximo}</Parte>
    {cartao.temCard && (
      <button type="button" className={BOTAO} onClick={onVerCard}>
        Ver o card completo
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    )}
  </div>
);

/** Kanban só de leitura. O detalhe abre ao lado; em tela menor, dentro do próprio cartão. */
export const Quadro: React.FC<{ onVerCard: () => void }> = ({ onVerCard }) => {
  const [aberto, setAberto] = useState('h2');
  const cartao = CARTOES.find((c) => c.id === aberto)!;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px]">
      <div className="min-w-0 space-y-3">
        <div className="grid gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_28px_minmax(0,0.85fr)]">
          {COLUNAS.map((c) => (
            <section key={c.nome} aria-label={c.nome} className="min-w-0 space-y-2 rounded-md bg-slate-100 p-2">
              <div className="space-y-0.5 px-1 lg:min-h-28">
                <h3 className="text-sm font-semibold text-slate-900">{c.nome}</h3>
                <p className="text-2xs text-slate-500">{c.limite}</p>
                <p className="text-xs leading-snug text-slate-700">{c.pergunta}</p>
              </div>
              {c.cartoes.map((k) => {
                const ativo = k.id === aberto;
                return (
                  <div
                    key={k.id}
                    className={`rounded-md border bg-white ${ativo ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-300 hover:border-slate-500'}`}
                 >
                    <button
                      type="button"
                      aria-pressed={ativo}
                      onClick={() => setAberto(k.id)}
                      className={`block w-full rounded-md p-2.5 text-left text-xs leading-snug text-slate-900 ${k.temCard ? 'font-semibold' : ''} ${FOCO}`}
                   >
                      {k.titulo}
                    </button>
                    {ativo && (
                      <div className="border-t border-slate-200 p-2.5 xl:hidden">
                        <Detalhe cartao={k} onVerCard={onVerCard} />
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          ))}
          <div className="flex items-center gap-2 py-1 lg:flex-col lg:py-0">
            <span className="h-0.5 flex-1 bg-amber-500 lg:h-auto lg:w-0.5" aria-hidden="true" />
            <strong className="text-xs font-semibold text-amber-800 lg:[writing-mode:vertical-rl] lg:rotate-180">Compromisso</strong>
            <span className="h-0.5 flex-1 bg-amber-500 lg:h-auto lg:w-0.5" aria-hidden="true" />
          </div>
          <section aria-label="Downstream" className="min-w-0 space-y-2 rounded-md border border-dashed border-slate-300 p-2.5">
            <h3 className="text-sm font-semibold text-slate-900">Downstream</h3>
            <p className="text-xs leading-snug text-slate-600">{COMPROMISSO}</p>
          </section>
        </div>
        <div className="rounded-md border border-dashed border-slate-300 px-3 py-2 text-xs leading-relaxed text-slate-600">
          <h3 className="font-semibold text-slate-700">Descartado, com motivo</h3>
          {DESCARTADOS.map((d) => (
            <p key={d.titulo}>
              {d.titulo}. Motivo: {d.motivo}
            </p>
          ))}
        </div>
      </div>
      <aside aria-live="polite" className="hidden space-y-3 self-start rounded-md border border-blue-200 bg-blue-50 p-4 xl:block">
        <h3 className="text-sm font-semibold leading-snug text-slate-900">{cartao.titulo}</h3>
        <Detalhe cartao={cartao} onVerCard={onVerCard} />
      </aside>
    </div>
  );
};
