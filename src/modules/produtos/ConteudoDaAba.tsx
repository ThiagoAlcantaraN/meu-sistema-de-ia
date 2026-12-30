import React from 'react';
import type { AppView } from '../../shared/types/domain';
import { Cases } from './abas/Cases';
import { Descoberta } from './abas/Descoberta';
import { Glossario } from './abas/Glossario';
import { Historias } from './abas/Historias';
import { Metricas } from './abas/Metricas';
import { Pessoas } from './abas/Pessoas';
import { Priorizacao } from './abas/Priorizacao';
import { ProdutoDeIa } from './abas/ProdutoDeIa';
import { Roadmap } from './abas/Roadmap';
import { VisaoGeral } from './abas/VisaoGeral';
import type { Local } from './endereco';
import type { AbaId } from './tipos';

export interface AbaProps {
  caseId: string | null;
  onIr: (local: Local) => void;
  onAbrirModulo: (view: AppView) => void;
}

const TELAS: Record<AbaId, React.FC<AbaProps>> = {
  'visao-geral': VisaoGeral,
  cases: Cases,
  descoberta: Descoberta,
  historias: Historias,
  roadmap: Roadmap,
  priorizacao: Priorizacao,
  metricas: Metricas,
  pessoas: Pessoas,
  'produto-de-ia': ProdutoDeIa,
  glossario: Glossario,
};

export const ConteudoDaAba: React.FC<AbaProps & { aba: AbaId }> = ({ aba, ...props }) => {
  const Tela = TELAS[aba];
  return <Tela {...props} />;
};
