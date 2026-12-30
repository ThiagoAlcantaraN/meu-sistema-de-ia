import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AppView } from '../../shared/types/domain';
import { Abas } from './componentes/Abas';
import { FOCO } from './componentes/base';
import { ConteudoDaAba } from './ConteudoDaAba';
import { ehProdutos, enderecoDe, lerLocal, type Local } from './endereco';

interface ProdutosViewProps {
  onBackHome: () => void;
  onSelectModule: (view: AppView) => void;
}

export const ProdutosView: React.FC<ProdutosViewProps> = ({ onBackHome, onSelectModule }) => {
  const [local, setLocal] = useState<Local>(() => lerLocal(window.location.search));

  // O Voltar e o Avançar do navegador passam pelas abas.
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
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
          <button type="button" onClick={onBackHome} className={`inline-flex items-center gap-1 rounded transition-colors hover:text-slate-900 ${FOCO}`}>
            <ArrowLeft className="h-3 w-3" />
            Home
          </button>
          <span aria-hidden="true">/</span>
          <span>Produtos</span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Produtos: do problema ao resultado</h1>
      </div>

      <Abas aba={local.aba} onTrocar={(aba) => ir({ aba, caseId: null })} />

      <div role="tabpanel" id="produtos-painel" aria-labelledby={`produtos-aba-${local.aba}`} className="min-w-0 space-y-4">
        <ConteudoDaAba key={local.aba} aba={local.aba} caseId={local.caseId} onIr={ir} onAbrirModulo={onSelectModule} />
      </div>
    </div>
  );
};
