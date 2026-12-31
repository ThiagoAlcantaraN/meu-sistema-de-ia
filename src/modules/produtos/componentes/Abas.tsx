import React, { useEffect, useRef } from 'react';
import { ABAS, type AbaId } from '../tipos';
import { andarComTeclado } from './teclado';

/** Setas, Home e End trocam de aba; no celular a barra rola sozinha até a aba aberta. */
export const Abas: React.FC<{ aba: AbaId; onTrocar: (aba: AbaId) => void }> = ({ aba, onTrocar }) => {
  const barra = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ativa = barra.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (ativa) barra.current!.scrollLeft = ativa.offsetLeft - (barra.current!.clientWidth - ativa.offsetWidth) / 2;
  }, [aba]);

  return (
    <div
      ref={barra}
      role="tablist"
      aria-label="Seções de Produtos"
      onKeyDown={(event) => andarComTeclado(event, ABAS, aba, onTrocar)}
      className="relative flex max-w-full overflow-x-auto [scrollbar-width:none]"
    >
      {ABAS.map((a) => {
        const ativa = a.id === aba;
        return (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`produtos-aba-${a.id}`}
            aria-selected={ativa}
            aria-controls="produtos-painel"
            tabIndex={ativa ? 0 : -1}
            onClick={() => onTrocar(a.id)}
            className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
              ativa ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {a.titulo}
          </button>
        );
      })}
    </div>
  );
};
