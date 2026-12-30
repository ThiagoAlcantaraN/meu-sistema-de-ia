import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { AbaProps } from '../ConteudoDaAba';
import { Bloco, BOTAO } from '../componentes/base';
import { Metodos } from '../componentes/MetodoCard';
import { PRODUTO_DE_IA } from '../conteudo/produtoDeIa';

const MODULOS = [
  { titulo: 'RAG', view: 'rag' },
  { titulo: 'MCP', view: 'mcp' },
  { titulo: 'Fine-tuning', view: 'fine-tuning' },
] as const;

export const ProdutoDeIa: React.FC<AbaProps> = ({ onIr, onAbrirModulo }) => (
  <>
    <Metodos metodos={PRODUTO_DE_IA} onAbrirCase={(caseId) => onIr({ aba: 'cases', caseId })} />
    <Bloco titulo="Veja a parte técnica">
      <div className="flex flex-wrap gap-2">
        {MODULOS.map((m) => (
          <button key={m.view} type="button" className={BOTAO} onClick={() => onAbrirModulo(m.view)}>
            {m.titulo}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ))}
      </div>
    </Bloco>
  </>
);
