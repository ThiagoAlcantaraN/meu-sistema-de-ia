/** Os tipos do conteúdo. Os textos ficam em conteudo/, e as telas só exibem. */

/** real: aconteceu comigo, só nos cases. didatico: inventado para explicar. */
export type Origem = 'real' | 'didatico';

export const ABAS = [
  { id: 'workflow', titulo: 'Como eu trabalho' },
  { id: 'upstream', titulo: 'Upstream' },
  { id: 'cases', titulo: 'Cases' },
  { id: 'consulta-rapida', titulo: 'Consulta rápida' },
] as const;
export type AbaId = (typeof ABAS)[number]['id'];

/** As etapas do workflow, na ordem. A última já é downstream. */
export const ETAPAS = [
  { id: 'mapear', nome: 'Mapear' },
  { id: 'roadmap', nome: 'Roadmap' },
  { id: 'epico', nome: 'Épico' },
  { id: 'requisitos', nome: 'Requisitos' },
  { id: 'historias', nome: 'Histórias' },
  { id: 'card', nome: 'Card' },
  { id: 'validar', nome: 'Validar' },
] as const;
export type EtapaId = (typeof ETAPAS)[number]['id'];

export interface Case {
  id: string;
  origem: 'real';
  titulo: string;
  resumo: string;
  situacao: string;
  desafio: string;
  oQueFiz: string[];
  resultado: string;
  decisaoDificil: string;
  oQueAprendi: string;
}
