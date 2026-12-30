import React from 'react';
import type { AppView } from '../../shared/types/domain';
import { Cases } from './abas/Cases';
import { VisaoGeral } from './abas/VisaoGeral';
import type { Local } from './endereco';
import type { AbaId } from './tipos';

export interface AbaProps {
  caseId: string | null;
  onIr: (local: Local) => void;
  onAbrirModulo: (view: AppView) => void;
}

const TELAS: Partial<Record<AbaId, React.FC<AbaProps>>> = {
  'visao-geral': VisaoGeral,
  cases: Cases,
};

export const ConteudoDaAba: React.FC<AbaProps & { aba: AbaId }> = ({ aba, ...props }) => {
  const Tela = TELAS[aba];
  return Tela ? <Tela {...props} /> : null;
};
