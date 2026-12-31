import type React from 'react';
import type { EtapaId } from '../../tipos';
import { CardCompleto } from '../CardCompleto';
import { Epico } from './Epico';
import { Escada } from './Escada';
import { Historias } from './Historias';
import { Inventario, Regras } from './Tabelas';
import { Roadmap } from './Roadmap';

/** O artefato de cada etapa. */
export const EXEMPLOS: Record<EtapaId, React.FC> = {
  mapear: Inventario,
  roadmap: Roadmap,
  epico: Epico,
  requisitos: Regras,
  historias: Historias,
  card: CardCompleto,
  validar: Escada,
};
