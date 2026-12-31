/** Lê o Markdown do card para a tela e monta o texto dos botões de copiar. */

export type Trecho =
  | { tipo: 'paragrafo'; linhas: string[] }
  | { tipo: 'lista'; itens: string[] }
  | { tipo: 'codigo'; texto: string }
  | { tipo: 'tabela'; cabecalho: string[]; linhas: string[][] };

export interface ParteDoCard {
  numero: number;
  titulo: string;
  trechos: Trecho[];
}

/** Linhas que precisam ficar sozinhas. Sem isso, o Markdown junta o critério inteiro em um parágrafo. */
const LINHA_PROPRIA = /^(CA\d+\.|Dado |Quando |Então |E |Como |quero |para )/;

const celulas = (linha: string) =>
  linha
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

function lerTrechos(linhas: string[]): Trecho[] {
  const trechos: Trecho[] = [];
  let novo = true;
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    const ultimo = trechos[trechos.length - 1];
    if (!linha.trim()) {
      novo = true;
      continue;
    }
    if (linha.startsWith('```')) {
      const fim = linhas.indexOf('```', i + 1);
      trechos.push({ tipo: 'codigo', texto: linhas.slice(i + 1, fim).join('\n') });
      i = fim;
      novo = true;
      continue;
    }
    if (linha.startsWith('|')) {
      if (!novo && ultimo?.tipo === 'tabela') {
        if (!/^[|\s:-]+$/.test(linha)) ultimo.linhas.push(celulas(linha));
      } else trechos.push({ tipo: 'tabela', cabecalho: celulas(linha), linhas: [] });
    } else if (linha.startsWith('- ')) {
      if (!novo && ultimo?.tipo === 'lista') ultimo.itens.push(linha.slice(2));
      else trechos.push({ tipo: 'lista', itens: [linha.slice(2)] });
    } else if (!novo && ultimo?.tipo === 'lista') ultimo.itens.push(`${ultimo.itens.pop()} ${linha.trim()}`);
    else if (!novo && ultimo?.tipo === 'paragrafo') {
      if (LINHA_PROPRIA.test(linha)) ultimo.linhas.push(linha);
      else ultimo.linhas.push(`${ultimo.linhas.pop()} ${linha}`);
    } else trechos.push({ tipo: 'paragrafo', linhas: [linha] });
    novo = false;
  }
  return trechos;
}

export function lerCard(corpo: string): { titulo: string; partes: ParteDoCard[] } {
  const [topo, ...secoes] = corpo.split(/^## /m);
  return {
    titulo: topo.replace(/^# /, '').trim(),
    partes: secoes.map((secao) => {
      const [cabeca, ...linhas] = secao.split('\n');
      const [, numero, titulo] = cabeca.match(/^(\d+)\. (.+)$/)!;
      return { numero: Number(numero), titulo, trechos: lerTrechos(linhas) };
    }),
  };
}

/** Dois espaços no fim da linha são a quebra de linha do Markdown. */
export function paraCopiar(corpo: string, campos: Array<{ rotulo: string; valor: string }> = []): string {
  const linhas = corpo.split('\n');
  const texto = linhas.map((l, i) => (LINHA_PROPRIA.test(linhas[i + 1] ?? '') && l.trim() && !l.startsWith('#') ? `${l}  ` : l)).join('\n');
  if (!campos.length) return `${texto}\n`;
  const [titulo, ...resto] = texto.split('\n');
  return [titulo, '', ...campos.map((c) => `- **${c.rotulo}:** ${c.valor}`), ...resto, ''].join('\n');
}
