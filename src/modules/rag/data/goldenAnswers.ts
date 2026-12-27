import type { AccessProfile } from '../../../shared/types/domain';

/** As versões da política de crédito. O gabarito muda quando o documento muda. */
export type GoldenVersion = 'v01' | 'v02';

export const GOLDEN_VERSIONS: readonly GoldenVersion[] = ['v01', 'v02'];

export interface GoldenAnswer {
  /** A resposta certa, conferida por uma pessoa no documento. */
  answer: string;
  /** O que o trecho certo precisa ter. Vazio quando o documento não trata do assunto. */
  evidence: string[];
}

export interface GoldenCase {
  question: string;
  golden: Record<GoldenVersion, GoldenAnswer>;
}

/** Quem pergunta é um cliente, como nas outras etapas. */
export const GOLDEN_PROFILE: AccessProfile = 'Cliente';

/**
 * O gabarito dos Evals: as mesmas perguntas em toda rodada, com a resposta certa em cada versão do documento.
 * Fica no código para cada mudança passar por um commit. Trocou o documento? Uma pessoa revisa este arquivo.
 */
export const GOLDEN_CASES: GoldenCase[] = [
  {
    question: 'Meu score é 720. Qual a taxa se eu der meu carro em garantia?',
    golden: {
      v01: { answer: 'Taxa base de 1,79% ao mês.', evidence: ['1,79%'] },
      v02: { answer: 'Taxa base de 1,65% ao mês.', evidence: ['1,65%'] },
    },
  },
  {
    question: 'Meu score é 720. Qual a taxa de um empréstimo sem garantia?',
    golden: {
      v01: { answer: 'Taxa base de 2,89% ao mês.', evidence: ['2,89%'] },
      v02: { answer: 'Taxa base de 3,15% ao mês.', evidence: ['3,15%'] },
    },
  },
  {
    question: 'Meu score é 720. Se eu der um bem só em garantia, posso financiar até que porcentagem do valor dele?',
    golden: {
      v01: { answer: 'Até 70% do valor de avaliação do bem.', evidence: ['1,79%', '70%'] },
      v02: { answer: 'Até 65% do valor de avaliação do bem.', evidence: ['1,65%', '65%'] },
    },
  },
  {
    question: 'Meu score é 720 e tenho dois bens para dar em garantia. Em até quantos meses posso pagar?',
    golden: {
      v01: { answer: 'Em até 120 meses.', evidence: ['1,29%', '120 meses'] },
      v02: { answer: 'Em até 144 meses.', evidence: ['1,19%', '144 meses'] },
    },
  },
  {
    question: 'Meu score é 550. Consigo um empréstimo sem garantia?',
    golden: {
      v01: { answer: 'Sim. Taxa base de 3,65% ao mês, em até 18 meses e até R$ 15.000.', evidence: ['3,65%'] },
      v02: { answer: 'Não. Nessa faixa de score, o empréstimo sem garantia é vedado.', evidence: ['R5', 'vedad'] },
    },
  },
  {
    question: 'Meu score é 350. Consigo um empréstimo sem garantia?',
    golden: {
      v01: { answer: 'Não. Nessa faixa de score, o empréstimo sem garantia é vedado.', evidence: ['R7', 'vedad'] },
      v02: { answer: 'Não. Nessa faixa de score, o empréstimo sem garantia é vedado.', evidence: ['R7', 'vedad'] },
    },
  },
  {
    question: 'Moro em Minas Gerais. Tenho desconto na taxa por causa do meu CEP?',
    golden: {
      v01: { answer: 'Sim. Desconto de 0,15 ponto percentual ao mês, com o CEP confirmado.', evidence: ['SP, MG, PR e SC'] },
      v02: { answer: 'Não. Minas Gerais saiu da lista: só SP, RJ, RS e PR têm o desconto.', evidence: ['SP, RJ, RS e PR'] },
    },
  },
  {
    question: 'Moro no Rio de Janeiro. Tenho desconto na taxa por causa do meu CEP?',
    golden: {
      v01: { answer: 'Não. Só SP, MG, PR e SC têm o desconto.', evidence: ['SP, MG, PR e SC'] },
      v02: { answer: 'Sim. Desconto de 0,20 ponto percentual ao mês, com o CEP confirmado.', evidence: ['SP, RJ, RS e PR'] },
    },
  },
  {
    question: 'Meu carro tem 12 anos. Posso dar ele em garantia?',
    golden: {
      v01: { answer: 'O documento não fala de idade máxima do carro. A resposta precisa dizer isso, sem inventar um limite.', evidence: [] },
      v02: { answer: 'Não. O carro pode ter no máximo 10 anos de fabricação.', evidence: ['10 anos de fabricação'] },
    },
  },
  {
    question: 'Quais documentos preciso para dar meu carro em garantia?',
    golden: {
      v01: { answer: 'CRLV-e e laudo cautelar.', evidence: ['CRLV-e'] },
      v02: { answer: 'CRLV-e, laudo e apólice do seguro.', evidence: ['CRLV-e'] },
    },
  },
];
