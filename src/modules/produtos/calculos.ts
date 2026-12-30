/** As contas das duas calculadoras, separadas da tela para ter teste. */

/** Um campo vazio não vale zero: a pessoa ainda está digitando. */
export const numeroDe = (texto: string): number => (texto.trim() === '' ? NaN : Number(texto.replace(',', '.')));

export const ESFORCO_MINIMO = 0.5;

export interface EntradaRice {
  /** Pessoas por trimestre. */
  alcance: number;
  impacto: number;
  /** De 0 a 1. */
  confianca: number;
  /** Pessoas-mês. */
  esforco: number;
}

/** (Alcance x Impacto x Confiança) / Esforço. Nulo enquanto algum valor não serve. */
export function rice({ alcance, impacto, confianca, esforco }: EntradaRice): number | null {
  if (!Number.isInteger(alcance) || alcance < 0 || !(esforco >= ESFORCO_MINIMO) || !Number.isFinite(esforco)) return null;
  return (alcance * impacto * confianca) / esforco;
}

/** Da maior nota para a menor. Quem está sem nota vai para o fim, e empate mantém a ordem. */
export const ordenarPorNota = <T extends { nota: number | null }>(itens: T[]): T[] =>
  [...itens].sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1));

/** 95% de confiança e 80% de poder. */
const Z = 1.96 + 0.8416;

export interface EntradaAB {
  /** Em %, como a pessoa digita. */
  conversao: number;
  /** Em pontos percentuais. */
  aumento: number;
  /** Soma dos dois grupos. */
  visitantesPorDia: number;
}

export type ResultadoAB = { ok: true; porGrupo: number; dias: number } | { ok: false; erro: string };

export function testeAB({ conversao, aumento, visitantesPorDia }: EntradaAB): ResultadoAB {
  if (![conversao, aumento, visitantesPorDia].every(Number.isFinite)) return { ok: false, erro: 'Preencha os três campos com números.' };
  if (conversao < 0) return { ok: false, erro: 'A conversão atual não pode ser negativa.' };
  if (aumento <= 0) return { ok: false, erro: 'O aumento precisa ser maior que zero.' };
  if (conversao + aumento >= 100) return { ok: false, erro: 'A conversão final (atual mais aumento) precisa ficar abaixo de 100%.' };
  if (visitantesPorDia <= 0) return { ok: false, erro: 'O número de visitantes precisa ser maior que zero.' };
  const p1 = conversao / 100;
  const p2 = (conversao + aumento) / 100;
  const porGrupo = Math.ceil((Z ** 2 * (p1 * (1 - p1) + p2 * (1 - p2))) / (p2 - p1) ** 2);
  return { ok: true, porGrupo, dias: Math.ceil((2 * porGrupo) / visitantesPorDia) };
}

export interface EtapaFunil {
  nome: string;
  pessoas: number;
}

/** A passagem de cada etapa para a seguinte, de 0 a 1, e qual delas é a menor. */
export function passagens(etapas: EtapaFunil[]) {
  const taxas = etapas.map((e, i) => (i ? e.pessoas / etapas[i - 1].pessoas : 1));
  const entre = taxas.slice(1);
  return { taxas, menor: entre.indexOf(Math.min(...entre)) + 1, total: etapas[etapas.length - 1].pessoas / etapas[0].pessoas };
}
