import { describe, expect, it } from 'vitest';
import { CASES } from '../../src/modules/produtos/conteudo/cases';
import { DESCOBERTA } from '../../src/modules/produtos/conteudo/descoberta';
import { buscarTermos, GLOSSARIO } from '../../src/modules/produtos/conteudo/glossario';
import { HISTORIA, HISTORIAS } from '../../src/modules/produtos/conteudo/historias';
import { METRICAS, ORIGEM_METRICAS } from '../../src/modules/produtos/conteudo/metricas';
import { PESSOAS } from '../../src/modules/produtos/conteudo/pessoas';
import { ORIGEM_RICE, PRIORIZACAO } from '../../src/modules/produtos/conteudo/priorizacao';
import { PRODUTO_DE_IA } from '../../src/modules/produtos/conteudo/produtoDeIa';
import { ORIGEM_ROADMAP } from '../../src/modules/produtos/conteudo/roadmap';
import { DESTAQUE } from '../../src/modules/produtos/conteudo/visaoGeral';
import { enderecoDe, enderecoFora, ehProdutos, lerLocal } from '../../src/modules/produtos/endereco';
import { ABAS } from '../../src/modules/produtos/tipos';

const METODOS = [...DESCOBERTA, ...HISTORIAS, ...PRIORIZACAO, ...METRICAS, ...PESSOAS, ...PRODUTO_DE_IA];

describe('origem dos exemplos', () => {
  it('só os 5 cases são reais', () => {
    expect(CASES).toHaveLength(5);
    expect(CASES.every((c) => c.origem === 'real')).toBe(true);
    const didaticos = [...METODOS.map((m) => m.origem), HISTORIA.origem, ORIGEM_RICE, ORIGEM_METRICAS, ORIGEM_ROADMAP];
    expect(new Set(didaticos)).toEqual(new Set(['didatico']));
  });
  it('todo link para um case aponta para um que existe', () => {
    const ids = CASES.map((c) => c.id);
    expect(ids).toContain(DESTAQUE.caseId);
    for (const m of METODOS) if (m.verCase) expect(ids).toContain(m.verCase.caseId);
  });
});

describe('endereço', () => {
  it('abre cada aba pelo link, e a primeira quando a aba não existe', () => {
    for (const { id } of ABAS) expect(lerLocal(`?aba=${id}`).aba).toBe(id);
    expect(lerLocal('').aba).toBe('visao-geral');
    expect(lerLocal('?aba=nada').aba).toBe('visao-geral');
    expect(ehProdutos('/produtos/')).toBe(true);
    expect(ehProdutos('/')).toBe(false);
  });
  it('leva o case só na aba de cases', () => {
    expect(lerLocal('?aba=cases&case=x').caseId).toBe('x');
    expect(lerLocal('?aba=pessoas&case=x').caseId).toBeNull();
  });
  it('mantém o nome do link de entrevista ao trocar de aba e ao sair', () => {
    expect(enderecoDe('?origem=iFood&aba=cases&case=x', { aba: 'pessoas', caseId: null })).toBe('/produtos?origem=iFood&aba=pessoas');
    expect(enderecoFora('?origem=iFood&aba=cases&case=x')).toBe('/?origem=iFood');
    expect(enderecoFora('?aba=cases')).toBe('/');
  });
});

describe('glossário', () => {
  it('acha sem ligar para acento e maiúscula', () => {
    expect(buscarTermos('EPICO').map((t) => t.termo)).toContain('Épico');
    expect(buscarTermos('hipótese').map((t) => t.termo)).toEqual(buscarTermos('hipotese').map((t) => t.termo));
    expect(buscarTermos('  ')).toHaveLength(GLOSSARIO.length);
    expect(buscarTermos('xyzw')).toEqual([]);
  });
});
