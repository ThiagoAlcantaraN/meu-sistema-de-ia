import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { lerCard, paraCopiar } from '../../src/modules/produtos/card';
import { CardCompleto } from '../../src/modules/produtos/componentes/CardCompleto';
import { ORIGEM_CALCULADORAS } from '../../src/modules/produtos/conteudo/calculadoras';
import { CAMPOS, CORPO, MODELO_EM_BRANCO, PORQUES } from '../../src/modules/produtos/conteudo/card';
import { CASES } from '../../src/modules/produtos/conteudo/cases';
import { HISTORIA, INVENTARIO, REGRAS, ROADMAP } from '../../src/modules/produtos/conteudo/exemplo';
import { buscarTermos, GLOSSARIO } from '../../src/modules/produtos/conteudo/glossario';
import { COLUNAS } from '../../src/modules/produtos/conteudo/upstream';
import { enderecoDe, enderecoFora, ehProdutos, lerLocal } from '../../src/modules/produtos/endereco';
import { ABAS, ETAPAS } from '../../src/modules/produtos/tipos';

describe('origem dos exemplos', () => {
  it('só os 5 cases são reais', () => {
    expect(CASES).toHaveLength(5);
    expect(CASES.every((c) => c.origem === 'real')).toBe(true);
    expect(ORIGEM_CALCULADORAS).toBe('didatico');
  });
});

describe('endereço', () => {
  it('abre cada aba e cada etapa pelo link', () => {
    for (const { id } of ABAS) expect(lerLocal(`?aba=${id}`).aba).toBe(id);
    for (const { id } of ETAPAS) {
      expect(lerLocal(`?aba=workflow&etapa=${id}`)).toEqual({ aba: 'workflow', etapa: id });
      expect(enderecoDe('', { aba: 'workflow', etapa: id })).toBe(`/produtos?aba=workflow&etapa=${id}`);
    }
    expect(ehProdutos('/produtos/')).toBe(true);
    expect(ehProdutos('/')).toBe(false);
  });
  it('sem aba, com aba antiga ou etapa errada, abre o começo do workflow', () => {
    const antigas = ['visao-geral', 'descoberta', 'historias', 'roadmap', 'priorizacao', 'metricas', 'pessoas', 'produto-de-ia', 'glossario'];
    for (const busca of ['', '?aba=nada', '?aba=workflow&etapa=nada', ...antigas.map((a) => `?aba=${a}`)]) {
      expect(lerLocal(busca), busca).toEqual({ aba: 'workflow', etapa: 'mapear' });
    }
  });
  it('leva o case só na aba de cases', () => {
    expect(lerLocal('?aba=cases&case=x').caseId).toBe('x');
    expect(lerLocal('?aba=upstream&case=x').caseId).toBeUndefined();
  });
  it('mantém o nome do link de entrevista ao trocar de aba e ao sair', () => {
    expect(enderecoDe('?origem=iFood&aba=cases&case=x', { aba: 'upstream' })).toBe('/produtos?origem=iFood&aba=upstream');
    expect(enderecoFora('?origem=iFood&aba=workflow&etapa=card')).toBe('/?origem=iFood');
    expect(enderecoFora('?aba=cases')).toBe('/');
  });
});

/** Só as palavras, para comparar a tela com a cópia sem a marcação de cada uma. */
const palavras = (texto: string) => texto.replace(/\s+/g, '');
const semMarcacao = (md: string) =>
  palavras(
    md
      .replace(/^```.*$/gm, '')
      .replace(/^\|[-|]+\|$/gm, '')
      .replace(/^#+ |^- /gm, '')
      .replace(/^\||\|$/gm, '')
      .replace(/ \| /g, ' ')
      .replace(/`/g, '')
  );

describe('card', () => {
  const html = renderToStaticMarkup(createElement(CardCompleto));
  const tela = palavras(
    html
      .replace(/<[^>]+>/g, '')
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, '>')
      .replace(/&lt;/g, '<')
      .replace(/&amp;/g, '&')
  );
  const copia = paraCopiar(CORPO, CAMPOS);

  it('a tela e a cópia têm o mesmo texto', () => {
    const [titulo, ...resto] = CORPO.split('\n');
    expect(tela).toContain(semMarcacao(titulo));
    expect(tela).toContain(semMarcacao(resto.join('\n')));
    expect(semMarcacao(copia)).toContain(semMarcacao(resto.join('\n')));
    for (const c of CAMPOS) {
      expect(tela).toContain(palavras(c.rotulo + c.valor));
      expect(copia).toContain(`- **${c.rotulo}:** ${c.valor}`);
    }
  });
  it('tem as 12 partes, cada uma com o seu porquê, e o modelo segue a mesma ordem', () => {
    const partes = lerCard(CORPO).partes;
    expect(partes.map((p) => p.numero)).toEqual(Object.keys(PORQUES).map(Number));
    expect(lerCard(MODELO_EM_BRANCO).partes.map((p) => p.titulo)).toEqual(partes.map((p) => p.titulo));
  });
  it('a cópia mantém cada linha do critério de aceite separada', () => {
    expect(copia).toContain('CA2. Período no limite  \nQuando Ana consulta de 02/08/2026 a 31/10/2026 (90 dias)  \nEntão');
    expect(copia).toContain('`***.456.789-**`');
  });
  it('as datas do exemplo batem com a regra de 90 dias', () => {
    const dias = (de: string, ate: string) => (Date.parse(ate) - Date.parse(de)) / 86_400_000;
    expect(dias('2026-08-02', '2026-10-31')).toBe(90);
    expect(dias('2026-08-01', '2026-10-31')).toBe(91);
  });
});

describe('fio do exemplo', () => {
  it('o mesmo item passa de uma etapa para a outra', () => {
    expect(INVENTARIO.linhas.map((l) => l[0])).toContain(INVENTARIO.segue);
    expect(ROADMAP.find((r) => r.segue)!.epico).toBe(`1. ${INVENTARIO.segue}`);
    const h2 = HISTORIA;
    expect(lerCard(CORPO).titulo).toBe(`${h2.numero}. ${h2.titulo} de um cliente`);
    const cartoes = COLUNAS.flatMap((c) => c.cartoes);
    expect(cartoes.filter((c) => c.temCard).map((c) => c.titulo)).toEqual([`${h2.numero}. ${h2.titulo}`]);
  });
  it('a história curta usa os valores do card', () => {
    const criterios = HISTORIA.criterios.join(' ');
    for (const valor of ['Ana', '1234-5', 'R$ 4.200,00', 'últimos 30 dias', '"O período máximo é de 90 dias."']) {
      expect(criterios).toContain(valor);
      expect(CORPO).toContain(valor);
    }
    for (const { rotulo, valor } of HISTORIA.campos.slice(1)) expect(CAMPOS).toContainEqual({ rotulo, valor });
  });
  it('toda regra que não foi descartada está no card', () => {
    for (const regra of REGRAS.seguem) expect(CORPO).toContain(`- ${regra}. `);
    for (const regra of REGRAS.descartadas) expect(CORPO).not.toContain(regra);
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
