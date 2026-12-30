import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Metodos } from '../componentes/MetodoCard';
import { DESCOBERTA, INTRO_DESCOBERTA } from '../conteudo/descoberta';

export const Descoberta: React.FC<AbaProps> = ({ onIr }) => (
  <>
    <p className="text-sm text-slate-600">{INTRO_DESCOBERTA}</p>
    <Metodos metodos={DESCOBERTA} onAbrirCase={(caseId) => onIr({ aba: 'cases', caseId })} />
  </>
);
