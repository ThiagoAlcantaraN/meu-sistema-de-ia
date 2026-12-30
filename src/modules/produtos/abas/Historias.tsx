import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Cartao, Parte } from '../componentes/base';
import { Metodos } from '../componentes/MetodoCard';
import { HISTORIA as H, HISTORIAS } from '../conteudo/historias';

const HistoriaCompleta: React.FC = () => (
  <Cartao titulo="História de usuário completa" linha={H.titulo} origem={H.origem}>
    <div className="space-y-4">
      <div className="space-y-4 rounded-lg border border-slate-300 border-t-4 border-t-blue-700 p-4 shadow-sm">
        <div className="text-base font-semibold text-slate-900">{H.titulo}</div>
        <Parte titulo="História">{H.historia}</Parte>
        <Parte titulo="Contexto">{H.contexto}</Parte>
        <Parte titulo="Critérios de aceite">
          <ol className="list-decimal space-y-2 pl-5">
            {H.criterios.map((c) => (
              <li key={c.dado}>
                <strong className="text-blue-800">Dado</strong> {c.dado}, <strong className="text-blue-800">quando</strong> {c.quando},{' '}
                <strong className="text-blue-800">então</strong> {c.entao}
              </li>
            ))}
          </ol>
        </Parte>
        <div className="grid gap-4 border-t border-slate-200 pt-4 md:grid-cols-3">
          <Parte titulo="Fora do escopo">{H.foraDoEscopo}</Parte>
          <Parte titulo="Como saberemos que funcionou">{H.comoSaberemos}</Parte>
          <Parte titulo="Dependências">{H.dependencias}</Parte>
        </div>
      </div>
      <p className="text-sm text-slate-600">{H.nota}</p>
    </div>
  </Cartao>
);

export const Historias: React.FC<AbaProps> = ({ onIr }) => (
  <div className="space-y-3">
    <HistoriaCompleta />
    <Metodos metodos={HISTORIAS} onAbrirCase={(caseId) => onIr({ aba: 'cases', caseId })} />
  </div>
);
