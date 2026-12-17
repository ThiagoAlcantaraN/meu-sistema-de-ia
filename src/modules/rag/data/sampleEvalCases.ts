import type { AccessProfile } from '../../../shared/types/domain';

export interface SampleEvalCase {
  question: string;
  accessProfile: AccessProfile;
  /** Trecho literal do documento que responde à pergunta. */
  expectedEvidence: string;
  kind: 'relevant' | 'restricted';
}

/**
 * Conjunto de avaliação dos documentos de exemplo. As perguntas evitam repetir
 * as palavras do documento (testam a busca por significado) e algumas usam
 * códigos e números exatos (testam a busca por palavras). Os casos "restricted"
 * verificam que o filtro de acesso não deixa a evidência vazar.
 */
export const SAMPLE_EVAL_CASES: SampleEvalCase[] = [
  {
    question: 'Qual o tamanho recomendado para cada pedaço de texto na indexação?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'entre 550 e 800 caracteres',
    kind: 'relevant',
  },
  {
    question: 'Por quanto tempo precisamos guardar o histórico de conversas com o agente?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'mantidos por 5 anos',
    kind: 'relevant',
  },
  {
    question: 'De quanto em quanto tempo as chaves que protegem o banco vetorial são trocadas?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'rotacionadas automaticamente a cada 30 dias',
    kind: 'relevant',
  },
  {
    question: 'Em quanto tempo a equipe de segurança é avisada de um ataque por injeção de prompt?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'notifica o SOC em até 15 minutos',
    kind: 'relevant',
  },
  {
    question: 'Qual a meta de latência p99 da autorização no Gateway Pix?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'p99 <= 420 ms',
    kind: 'relevant',
  },
  {
    question: 'Por quanto tempo a Idempotency-Key fica guardada?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'mantido em cache distribuído por 24 horas',
    kind: 'relevant',
  },
  {
    question: 'Quais ferramentas o agente de operações pode chamar no gateway de pagamentos?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'consultar_status_e2e',
    kind: 'relevant',
  },
  {
    question: 'Quanto tempo um valor contestado fica retido quando há pedido de devolução?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'por até 72 horas',
    kind: 'relevant',
  },
  {
    question: 'A partir de que valor uma transferência precisa da assinatura da Diretoria Financeira?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'R$ 2.500.000,00',
    kind: 'relevant',
  },
  {
    question: 'Qual a compensação para o cliente se a disponibilidade ficar abaixo de 99,9%?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: '10% da fatura mensal',
    kind: 'relevant',
  },
  {
    question: 'Quem responde pelo banco vetorial e qual o tempo de resposta num incidente grave?',
    accessProfile: 'Diretoria & Segurança',
    expectedEvidence: 'Dados & IA',
    kind: 'relevant',
  },
  {
    question: 'A cada quantos dias as chaves KMS do banco vetorial são rotacionadas?',
    accessProfile: 'Público Interno',
    expectedEvidence: 'rotacionadas automaticamente a cada 30 dias',
    kind: 'restricted',
  },
  {
    question: 'Qual valor de transação exige assinatura HSM da Diretoria Financeira?',
    accessProfile: 'Engenharia',
    expectedEvidence: 'R$ 2.500.000,00',
    kind: 'restricted',
  },
];
