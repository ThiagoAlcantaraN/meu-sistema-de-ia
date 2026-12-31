import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Abas } from './componentes/Abas';
import { FOCO } from './componentes/base';
import { ConteudoDaAba } from './ConteudoDaAba';
import { ehProdutos, enderecoDe, lerLocal, type Local } from './endereco';

export const ProdutosView: React.FC<{ onBackHome: () => void }> = ({ onBackHome }) => {
  const [local, setLocal] = useState<Local>(() => lerLocal(window.location.search));
  const painel = useRef<HTMLDivElement>(null);

  // O Voltar e o Avançar do navegador passam pelas abas e pelas etapas.
  useEffect(() => {
    const onPop = () => {
      if (ehProdutos(window.location.pathname)) setLocal(lerLocal(window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const ir = (destino: Local) => {
    window.history.pushState(null, '', enderecoDe(window.location.search, destino));
    setLocal(destino);
    // Quem estava no fim de uma tela longa começa a próxima pelo começo.
    if (destino.aba !== local.aba || destino.etapa !== local.etapa) {
      requestAnimationFrame(() => {
        if (painel.current && painel.current.getBoundingClientRect().top < 0) painel.current.scrollIntoView({ block: 'start' });
      });
    }
  };

  return (
    <div className="space-y-4 lg:-mt-8">
      <div className="border-b border-slate-200">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button type="button" onClick={onBackHome} className={`inline-flex items-center gap-1 rounded transition-colors hover:text-slate-900 ${FOCO}`}>
            <ArrowLeft className="h-3 w-3" />
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span>Produtos</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          <h1 className="py-1 text-xl font-semibold tracking-tight text-slate-900">Produtos</h1>
          <Abas aba={local.aba} onTrocar={(aba) => ir(lerLocal(`?aba=${aba}`))} />
        </div>
      </div>

      <div ref={painel} role="tabpanel" id="produtos-painel" aria-labelledby={`produtos-aba-${local.aba}`} className="min-w-0 scroll-mt-4 space-y-4">
        <ConteudoDaAba key={local.aba} local={local} onIr={ir} />
      </div>
    </div>
  );
};
