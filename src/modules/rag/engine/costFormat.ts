/** Os totais do custo: só os centavos inteiros, sem arredondar para cima (0,0288 aparece como 0,02). */
export const wholeCents = (value: number) => Math.floor(value * 100 + 1e-6) / 100;

type Currency = 'USD' | 'BRL';

const format = (value: number, currency: Currency) => value.toLocaleString('pt-BR', { style: 'currency', currency });

export const totalMoney = (value: number, currency: Currency) =>
  value > 0 && wholeCents(value) === 0 ? `< ${format(0.01, currency)}` : format(wholeCents(value), currency);

/** A diferença entre dois totais como aparecem na tela, para a conta fechar com o que se lê. */
export const totalDifference = (larger: number, smaller: number) => Math.round((wholeCents(larger) - wholeCents(smaller)) * 100) / 100;
