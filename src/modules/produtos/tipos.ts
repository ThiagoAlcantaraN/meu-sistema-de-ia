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

/** Cada forma de mostrar um exemplo. Um exemplo pode juntar mais de uma. */
export type Exemplo =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'lista'; itens: string[]; numerada?: boolean }
  | { tipo: 'pares'; itens: Array<{ rotulo: string; texto: string }> }
  | { tipo: 'colunas'; colunas: Array<{ titulo: string; tom?: 'bom' | 'ruim'; itens: string[]; numerada?: boolean; depois?: string }> }
  | { tipo: 'tabela'; cabecalho: string[]; linhas: string[][] }
  | { tipo: 'arvore'; resultado: string; dores: Array<{ dor: string; solucoes: Array<{ solucao: string; teste: string }> }> }
  | { tipo: 'escada'; degraus: Array<{ titulo: string; avanca?: string }> }
  | { tipo: 'matriz'; quadrantes: Array<{ eixos: string; titulo: string; texto: string }> }
  | { tipo: 'regua'; de: string; ate: string; pontos: Array<{ titulo: string; texto: string }> };

export interface Metodo {
  id: string;
  titulo: string;
  origem: Origem;
  oQueE: string;
  quandoUsar: string;
  exemplo: Exemplo[];
  cuidado: string;
  /** Leva a um case, com o texto do link. */
  verCase?: { texto: string; caseId: string };
}

export interface Case {
  id: string;
  origem: 'real';
  titulo: string;
  resumo: string;
  etiquetas: string[];
  situacao: string;
  desafio: string;
  oQueFiz: string[];
  resultado: string;
  comoFoiMedido?: string;
  decisaoDificil: string;
  oQueAprendi: string;
}
