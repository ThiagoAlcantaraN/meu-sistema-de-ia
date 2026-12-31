import React from 'react';
import { INVENTARIO, NAO_FUNCIONAL, REGRAS } from '../../conteudo/exemplo';
import { Tabela } from '../base';
import { Nota, Segue } from './partes';

export const Inventario: React.FC = () => (
  <>
    <Tabela
      rotulo="Inventário dos sistemas"
      cabecalho={INVENTARIO.cabecalho}
      linhas={INVENTARIO.linhas}
      destaques={[INVENTARIO.segue]}
      larguraMinima="min-w-[600px]"
    />
    <Segue />
  </>
);

export const Regras: React.FC = () => (
  <>
    <Tabela
      rotulo="Regras levantadas"
      cabecalho={REGRAS.cabecalho}
      linhas={REGRAS.linhas}
      destaques={REGRAS.seguem}
      apagadas={REGRAS.descartadas}
      larguraMinima="min-w-[560px]"
    />
    <Segue />
    <Nota>{NAO_FUNCIONAL}</Nota>
  </>
);
