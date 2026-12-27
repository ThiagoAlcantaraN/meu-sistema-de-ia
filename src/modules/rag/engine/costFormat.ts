/** Os totais do custo: só os centavos inteiros, sem arredondar para cima (0,0288 aparece como 0,02). */
export const wholeCents = (value: number) => Math.floor(value * 100 + 1e-6) / 100;

type Currency = 'USD' | 'BRL';

const format = (value: number, currency: Currency) => value.toLocaleString('pt-BR', { style: 'currency', currency });

export const totalMoney = (value: number, currency: Currency) =>
  value > 0 && wholeCents(value) === 0 ? `< ${format(0.01, currency)}` : format(wholeCents(value), currency);

/** A diferença entre dois totais como aparecem na tela, para a conta fechar com o que se lê. */
export const totalDifference = (larger: number, smaller: number) => Math.round((wholeCents(larger) - wholeCents(smaller)) * 100) / 100;

/** O que fica escrito ao lado dos totais. Aparece sempre, inclusive com a soma zerada. */
export function comparisonNotes(withUsd: number, withoutUsd: number, rate: number): { cheaper: string; dearer: string } {
  const difference = totalDifference(withoutUsd * rate, withUsd * rate);
  // Só indexar custa com roteamento e não custa sem ele: a economia vem com as perguntas.
  if (withUsd > withoutUsd) {
    return { cheaper: 'Ainda sem economia: ela vem com as perguntas', dearer: `${difference < 0 ? totalMoney(-difference, 'BRL') : `menos de ${format(0.01, 'BRL')}`} mais barato por enquanto` };
  }
  const percent = withoutUsd > 0 ? Math.round((1 - withUsd / withoutUsd) * 100) : 0;
  return { cheaper: `${percent}% mais barato com roteamento`, dearer: `${totalMoney(Math.max(0, difference), 'BRL')} mais caro` };
}
