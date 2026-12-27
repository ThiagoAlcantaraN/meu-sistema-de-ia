/**
 * O que vai para o modelo. O antes e o depois usam a mesma instrução; a única
 * diferença é a lista de exemplos de treino na mensagem.
 */
import { trainRows, type ExampleRow } from './dataset';

export const INSTRUCTION = [
  'Você lê uma cláusula de acordo coletivo de trabalho e devolve um JSON com estes campos:',
  '- categoria: o tema da cláusula, em minúsculas, sem acento e com _ no lugar do espaço',
  '- estado: a sigla da UF',
  '- tipo_clausula: o que a cláusula faz com a regra, em uma palavra minúscula e sem acento',
  '- valor_anterior: o número que valia antes, ou null se a cláusula não trouxer',
  '- valor_novo: o número que passa a valer, ou null se a cláusula não trouxer',
  '- acao_para_empresa: a ação que a empresa precisa executar',
  'Valores são números, sem R$ e sem %. Se o valor é mantido, o anterior e o novo são iguais.',
  'Responda somente com o JSON, sem texto em volta e sem bloco de código.',
].join('\n');

const clause = (entrada: string) => `CLÁUSULA:\n${entrada}`;

export const messageBefore = (test: ExampleRow) => clause(test.entrada);

/** Recebe todas as linhas e filtra aqui: uma linha de teste nunca vira exemplo. */
export const messageAfter = (rows: ExampleRow[], test: ExampleRow) =>
  [
    'EXEMPLOS JÁ REVISADOS POR ESPECIALISTAS:',
    ...trainRows(rows).map((row) => `${clause(row.entrada)}\nJSON:\n${JSON.stringify(row.saida)}`),
    'AGORA RESPONDA:',
    clause(test.entrada),
  ].join('\n\n');
