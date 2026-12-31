import React from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { TEXTOS } from '../conteudo/workflow';
import { ETAPAS, type EtapaId } from '../tipos';
import { BOTAO, Lista, Parte } from './base';
import { EXEMPLOS } from './exemplos';

const maiuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1);

/** As mesmas partes, na mesma posição, em toda etapa. O que muda é o exemplo. */
export const Etapa: React.FC<{ etapa: EtapaId; onTrocar: (etapa: EtapaId) => void }> = ({ etapa, onTrocar }) => {
  const i = ETAPAS.findIndex((e) => e.id === etapa);
  const [antes, depois] = [ETAPAS[i - 1], ETAPAS[i + 1]];
  const texto = TEXTOS[etapa];
  const Exemplo = EXEMPLOS[etapa];
  return (
    <section role="tabpanel" id="etapa-painel" aria-labelledby={`etapa-aba-${etapa}`} className="min-w-0 rounded-lg border border-slate-200 bg-white">
      <header className="border-b border-slate-200 px-4 py-3 sm:px-5">
        <h2 className="text-xs font-semibold text-slate-500">
          Etapa {i + 1}. {ETAPAS[i].nome}
        </h2>
        <p className="font-display text-lg font-semibold leading-snug text-slate-900">
          <span className="sr-only">Pergunta: </span>
          {texto.pergunta}
        </p>
      </header>
      <div className="grid gap-5 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)] lg:gap-6">
        <div className="min-w-0 space-y-4 self-start lg:sticky lg:top-4">
          <Parte titulo="Como eu faço">
            <Lista itens={texto.comoFaco} />
          </Parte>
          <Parte titulo="Como a IA ajuda">{maiuscula(texto.comoAIaAjuda)}</Parte>
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 text-xs font-semibold text-slate-500">O exemplo</h3>
          {Exemplo && <Exemplo />}
        </div>
      </div>
      <footer className="space-y-3 border-t border-slate-200 px-4 py-3 sm:px-5">
        <p className="flex items-start gap-2 text-sm text-slate-800">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>
            <strong className="font-semibold">Pronto quando:</strong> {texto.prontoQuando}
          </span>
        </p>
        {/* A folga à direita é da coruja, que fica por cima do canto da tela. */}
        <div className="flex justify-between gap-3 pr-16">
          {antes ? (
            <button type="button" onClick={() => onTrocar(antes.id)} className={BOTAO}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {antes.nome}
            </button>
          ) : (
            <span />
          )}
          {depois && (
            <button type="button" onClick={() => onTrocar(depois.id)} className={BOTAO}>
              {depois.nome}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </footer>
    </section>
  );
};
