import React from 'react';
import type { AbaProps } from '../ConteudoDaAba';
import { CalculadoraAB } from '../componentes/CalculadoraAB';
import { CalculadoraRice } from '../componentes/CalculadoraRice';
import { Glossario } from '../componentes/Glossario';

export const ConsultaRapida: React.FC<AbaProps> = () => (
  <>
    <CalculadoraRice />
    <CalculadoraAB />
    <Glossario />
  </>
);
