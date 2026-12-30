import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { Metodo } from '../tipos';
import { BOTAO, Cartao, Parte } from './base';
import { ExemploView } from './ExemploView';

export type AbrirCase = (caseId: string) => void;

/** As quatro partes, sempre na mesma ordem, para eu achar rápido durante a conversa. */
export const MetodoCard: React.FC<{ metodo: Metodo; onAbrirCase: AbrirCase }> = ({ metodo: m, onAbrirCase }) => (
  <Cartao titulo={m.titulo} linha={m.oQueE} origem={m.origem}>
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Parte titulo="O que é">{m.oQueE}</Parte>
        <Parte titulo="Quando usar">{m.quandoUsar}</Parte>
      </div>
      <Parte titulo="Exemplo">
        <div className="space-y-3">
          {m.exemplo.map((e, i) => (
            <ExemploView key={i} exemplo={e} />
          ))}
        </div>
      </Parte>
      <div className="rounded-md border-l-4 border-amber-400 bg-amber-50 px-3 py-2">
        <Parte titulo="Cuidado">{m.cuidado}</Parte>
      </div>
      {m.verCase && (
        <button type="button" className={BOTAO} onClick={() => onAbrirCase(m.verCase!.caseId)}>
          {m.verCase.texto}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  </Cartao>
);

export const Metodos: React.FC<{ metodos: Metodo[]; onAbrirCase: AbrirCase }> = ({ metodos, onAbrirCase }) => (
  <div className="space-y-3">
    {metodos.map((m) => (
      <MetodoCard key={m.id} metodo={m} onAbrirCase={onAbrirCase} />
    ))}
  </div>
);
