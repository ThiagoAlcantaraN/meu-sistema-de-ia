import { describe, expect, it } from 'vitest';
import { numeroDe, ordenarPorNota, passagens, rice, testeAB } from '../../src/modules/produtos/calculos';
import { EXEMPLO_AB, FUNIL } from '../../src/modules/produtos/conteudo/metricas';
import { INICIATIVAS } from '../../src/modules/produtos/conteudo/priorizacao';

describe('RICE', () => {
  it('dá as notas do exemplo inicial', () => {
    expect(INICIATIVAS.map(rice)).toEqual([2000, 1600, 1200, 200, 40]);
  });
  it('não dá nota com alcance quebrado ou negativo, esforço baixo demais ou campo vazio', () => {
    const base = { alcance: 100, impacto: 1, confianca: 1, esforco: 1 };
    expect(rice({ ...base, alcance: 1.5 })).toBeNull();
    expect(rice({ ...base, alcance: -1 })).toBeNull();
    expect(rice({ ...base, esforco: 0.4 })).toBeNull();
    expect(rice({ ...base, esforco: numeroDe('') })).toBeNull();
    expect(rice({ ...base, esforco: 0.5 })).toBe(200);
  });
  it('ordena da maior nota para a menor e deixa quem não tem nota no fim', () => {
    expect(ordenarPorNota([{ nota: 0 }, { nota: null }, { nota: 9 }]).map((i) => i.nota)).toEqual([9, 0, null]);
  });
});

describe('teste A/B', () => {
  it('dá 3.839 pessoas por grupo e 8 dias no exemplo inicial', () => {
    expect(testeAB(EXEMPLO_AB)).toEqual({ ok: true, porGrupo: 3839, dias: 8 });
  });
  it('recusa entradas que não fazem sentido', () => {
    for (const errado of [{ aumento: 0 }, { aumento: 90 }, { visitantesPorDia: 0 }, { conversao: -1 }, { conversao: NaN }]) {
      expect(testeAB({ ...EXEMPLO_AB, ...errado }).ok, JSON.stringify(errado)).toBe(false);
    }
  });
});

describe('funil', () => {
  it('calcula as passagens, acha a menor e o total', () => {
    const { taxas, menor, total } = passagens(FUNIL);
    expect(taxas.slice(1)).toEqual([0.4, 0.3, 0.75, 0.8]);
    expect(FUNIL[menor].nome).toBe('Enviaram o pedido');
    expect(total).toBeCloseTo(0.072);
  });
});
