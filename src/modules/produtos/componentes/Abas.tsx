import React, { useEffect, useRef } from 'react';
import { ABAS, type AbaId } from '../tipos';

/** Setas, Home e End trocam de aba; no celular a barra rola sozinha até a aba aberta. */
export const Abas: React.FC<{ aba: AbaId; onTrocar: (aba: AbaId) => void }> = ({ aba, onTrocar }) => {
  const barra = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ativa = barra.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (ativa) barra.current!.scrollLeft = ativa.offsetLeft - (barra.current!.clientWidth - ativa.offsetWidth) / 2;
  }, [aba]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const atual = ABAS.findIndex((a) => a.id === aba);
    const ultima = ABAS.length - 1;
    const destino = {
      ArrowRight: atual === ultima ? 0 : atual + 1,
      ArrowLeft: atual === 0 ? ultima : atual - 1,
      Home: 0,
      End: ultima,
    }[event.key];
    if (destino === undefined) return;
    event.preventDefault();
    onTrocar(ABAS[destino].id);
    barra.current?.querySelectorAll<HTMLElement>('[role=tab]')[destino]?.focus();
  };

  return (
    <div
      ref={barra}
      role="tablist"
      aria-label="Seções de Produtos"
      onKeyDown={onKeyDown}
      className="relative flex overflow-x-auto shadow-[inset_0_-1px_0_#e2e8f0] [scrollbar-width:none] md:flex-wrap"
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
            className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 md:px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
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
