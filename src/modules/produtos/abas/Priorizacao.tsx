import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { Bloco, Tabela } from '../componentes/base';
import { CalculadoraRice } from '../componentes/CalculadoraRice';
import { Metodos } from '../componentes/MetodoCard';
import { PRIORIZACAO, QUAL_USAR } from '../conteudo/priorizacao';

export const Priorizacao: React.FC<AbaProps> = ({ onIr }) => (
  <>
    <CalculadoraRice />
    <Metodos metodos={PRIORIZACAO} onAbrirCase={(caseId) => onIr({ aba: 'cases', caseId })} />
    <Bloco titulo="Qual usar?">
      <Tabela rotulo="Qual método usar em cada situação" cabecalho={['Situação', 'Método']} linhas={QUAL_USAR} />
    </Bloco>
  </>
);
