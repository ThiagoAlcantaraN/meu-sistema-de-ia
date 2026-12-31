import React from 'react';
import { Cases } from './abas/Cases';
import { ConsultaRapida } from './abas/ConsultaRapida';
import { Upstream } from './abas/Upstream';
import { Workflow } from './abas/Workflow';
import type { Local } from './endereco';
import type { AbaId } from './tipos';

export interface AbaProps {
  local: Local;
  onIr: (local: Local) => void;
}

const TELAS: Record<AbaId, React.FC<AbaProps>> = {
  workflow: Workflow,
  upstream: Upstream,
  cases: Cases,
  'consulta-rapida': ConsultaRapida,
};

export const ConteudoDaAba: React.FC<AbaProps> = (props) => {
  const Tela = TELAS[props.local.aba];
  return <Tela {...props} />;
};
