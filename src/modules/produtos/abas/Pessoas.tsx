import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Metodos } from '../componentes/MetodoCard';
import { PESSOAS } from '../conteudo/pessoas';

export const Pessoas: React.FC<AbaProps> = ({ onIr }) => (
  <Metodos metodos={PESSOAS} onAbrirCase={(caseId) => onIr({ aba: 'cases', caseId })} />
);
