import { expect, it } from 'vitest';
import { totalDifference, totalMoney } from '../../src/modules/rag/engine/costFormat';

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
