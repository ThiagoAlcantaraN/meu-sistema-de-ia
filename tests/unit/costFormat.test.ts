import { expect, it } from 'vitest';
import { comparisonNotes, totalDifference, totalMoney } from '../../src/modules/rag/engine/costFormat';

const plain = (s: string) => s.replace(/\s/g, ' ');

it('mostra só duas casas, sem arredondar para cima', () => {
  expect(plain(totalMoney(0.0288, 'USD'))).toBe('US$ 0,02');
  expect(plain(totalMoney(0.1635, 'BRL'))).toBe('R$ 0,16');
  expect(plain(totalMoney(0.29, 'BRL'))).toBe('R$ 0,29');
  expect(plain(totalMoney(0, 'BRL'))).toBe('R$ 0,00');
});

it('menos de um centavo não vira zero', () => {
  expect(plain(totalMoney(0.003, 'USD'))).toBe('< US$ 0,01');
});

it('a diferença fecha com os dois valores da tela', () => {
  expect(totalDifference(0.4518, 0.1635)).toBe(0.29);
});

it('os textos da comparação nunca somem', () => {
  const notes = (a: number, b: number) => Object.values(comparisonNotes(a, b, 5)).map(plain);
  expect(notes(0, 0)).toEqual(['0% mais barato com roteamento', 'R$ 0,00 mais caro']);
  expect(notes(0.1, 1)).toEqual(['90% mais barato com roteamento', 'R$ 4,50 mais caro']);
  expect(notes(0.0007, 0)[1]).toBe('menos de R$ 0,01 mais barato por enquanto');
  // Só a indexação rodou: não digo que há economia.
  expect(notes(0.1, 0)).toEqual(['Ainda sem economia: ela vem com as perguntas', 'R$ 0,50 mais barato por enquanto']);
});
