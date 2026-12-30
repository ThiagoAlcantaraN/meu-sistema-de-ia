/** Os tipos do conteúdo. Os textos ficam em conteudo/, e as telas só exibem. */

/** real: aconteceu comigo, só nos cases. didatico: inventado para explicar um método. */
export type Origem = 'real' | 'didatico';

export const ABAS = [
  { id: 'visao-geral', titulo: 'Visão geral' },
  { id: 'cases', titulo: 'Cases' },
  { id: 'descoberta', titulo: 'Descoberta' },
  { id: 'historias', titulo: 'Histórias e entrega' },
  { id: 'roadmap', titulo: 'Roadmap' },
  { id: 'priorizacao', titulo: 'Priorização' },
  { id: 'metricas', titulo: 'Métricas e testes' },
  { id: 'pessoas', titulo: 'Pessoas' },
  { id: 'produto-de-ia', titulo: 'Produto de IA' },
  { id: 'glossario', titulo: 'Glossário' },
] as const;
export type AbaId = (typeof ABAS)[number]['id'];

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
