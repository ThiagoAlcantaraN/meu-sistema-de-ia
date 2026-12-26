/**
 * A massa de teste: uma faculdade fictícia. Cerca de 60% das perguntas se
 * repetem ou dizem a mesma coisa com outras palavras; 40% são únicas. Entre as
 * repetidas, algumas trazem dado pessoal (inventado), que não pode ir para o cache.
 *
 * A mesma quantidade gera sempre as mesmas perguntas, com os mesmos atrasos e
 * as mesmas falhas: só assim dá para comparar uma execução com a outra.
 */
import { labConfig } from './config';

export interface LabQuestion {
  /** Posição na chegada, de 0 a N-1. */
  index: number;
  text: string;
  documentId: string;
  answer: string;
  /** Atraso da LLM simulada para esta pergunta. */
  llmMs: number;
  /** Quantas tentativas falham antes de dar certo; Infinity falha sempre. */
  failedAttempts: number;
}

interface Topic {
  documentId: string;
  answer: string;
  /** Jeitos diferentes de pedir a mesma informação. */
  phrasings: string[];
}

/** Os vizinhos (matrícula e trancamento, por exemplo) são parecidos no texto e diferentes na resposta. */
export const TOPICS: Topic[] = [
  { documentId: 'calendario', answer: 'A matrícula vai até 10 de fevereiro.', phrasings: ['Qual o prazo de matrícula?', 'Até quando posso me matricular?', 'Qual é a data limite para fazer a matrícula?', 'Quando termina o período de matrícula?'] },
  { documentId: 'calendario', answer: 'O trancamento vai até 15 de abril.', phrasings: ['Qual o prazo de trancamento?', 'Até quando posso trancar o curso?', 'Qual é a data limite para trancar?', 'Quando termina o período de trancamento?'] },
  { documentId: 'calendario', answer: 'A rematrícula vai de 5 a 20 de janeiro.', phrasings: ['Qual o prazo de rematrícula?', 'Até quando posso renovar a matrícula?', 'Quando é o período de rematrícula?'] },
  { documentId: 'calendario', answer: 'As aulas começam em 17 de fevereiro.', phrasings: ['Quando começam as aulas?', 'Qual o dia de início das aulas?', 'Em que data o semestre letivo começa?'] },
  { documentId: 'calendario', answer: 'As aulas terminam em 4 de julho.', phrasings: ['Quando terminam as aulas?', 'Qual o último dia de aula?', 'Em que data o semestre letivo acaba?'] },
  { documentId: 'financeiro', answer: 'A mensalidade vence todo dia 10.', phrasings: ['Quando vence a mensalidade?', 'Qual o dia de vencimento da mensalidade?', 'Até que dia pago a mensalidade?'] },
  { documentId: 'financeiro', answer: 'A multa por atraso é de 2%, mais 1% ao mês.', phrasings: ['Qual a multa por atraso da mensalidade?', 'Quanto pago a mais se atrasar a mensalidade?', 'O que é cobrado quando a mensalidade atrasa?'] },
  { documentId: 'financeiro', answer: 'A segunda via do boleto sai no portal, em Financeiro.', phrasings: ['Como tiro a segunda via do boleto?', 'Onde emito o boleto de novo?', 'Perdi o boleto, como gero outro?'] },
  { documentId: 'bolsas', answer: 'A bolsa de monitoria é de R$ 600 por mês.', phrasings: ['Qual o valor da bolsa de monitoria?', 'Quanto ganha um monitor?', 'Quanto paga a monitoria?'] },
  { documentId: 'bolsas', answer: 'A bolsa de iniciação científica é de R$ 700 por mês.', phrasings: ['Qual o valor da bolsa de iniciação científica?', 'Quanto ganha um aluno de iniciação científica?', 'Quanto paga a iniciação científica?'] },
  { documentId: 'biblioteca', answer: 'Cada aluno pode pegar 5 livros emprestados.', phrasings: ['Quantos livros posso pegar emprestados?', 'Qual o limite de livros por aluno na biblioteca?', 'Quantos livros a biblioteca empresta de uma vez?'] },
  { documentId: 'biblioteca', answer: 'O empréstimo dura 14 dias.', phrasings: ['Por quantos dias posso ficar com um livro?', 'Qual o prazo de devolução dos livros?', 'Quanto tempo dura o empréstimo da biblioteca?'] },
  { documentId: 'biblioteca', answer: 'A biblioteca abre das 8h às 22h.', phrasings: ['Qual o horário da biblioteca?', 'Que horas a biblioteca abre e fecha?', 'Até que horas a biblioteca funciona?'] },
  { documentId: 'secretaria', answer: 'A secretaria atende das 9h às 18h.', phrasings: ['Qual o horário da secretaria?', 'Que horas a secretaria abre e fecha?', 'Até que horas a secretaria atende?'] },
  { documentId: 'secretaria', answer: 'O histórico escolar fica pronto em 5 dias úteis.', phrasings: ['Em quanto tempo sai o histórico escolar?', 'Quanto demora para emitir o histórico?', 'Qual o prazo do histórico escolar?'] },
  { documentId: 'secretaria', answer: 'O diploma fica pronto em 60 dias.', phrasings: ['Em quanto tempo sai o diploma?', 'Quanto demora para emitir o diploma?', 'Qual o prazo do diploma?'] },
  { documentId: 'regulamento', answer: 'A frequência mínima é de 75%.', phrasings: ['Qual a frequência mínima para passar?', 'Quantas faltas reprovam?', 'Qual o mínimo de presença exigido?'] },
  { documentId: 'regulamento', answer: 'A nota mínima é 6,0.', phrasings: ['Qual a nota mínima para passar?', 'Com que nota sou aprovado?', 'Qual a média para aprovação?'] },
  { documentId: 'estagio', answer: 'O estágio obrigatório tem 300 horas.', phrasings: ['Quantas horas de estágio obrigatório preciso fazer?', 'Qual a carga horária do estágio obrigatório?', 'Quanto tempo de estágio é exigido?'] },
  { documentId: 'estagio', answer: 'As atividades complementares somam 120 horas.', phrasings: ['Quantas horas de atividades complementares preciso fazer?', 'Qual a carga horária das atividades complementares?', 'Quanto tempo de atividade complementar é exigido?'] },
];

/** Repetem de propósito: nem assim uma pode aproveitar a resposta da outra. */
export const PERSONAL_QUESTIONS: Pick<LabQuestion, 'text' | 'documentId' | 'answer'>[] = [
  { text: 'Qual a situação da matrícula do CPF 000.000.001-91?', documentId: 'secretaria', answer: 'A matrícula desse CPF está ativa.' },
  { text: 'Enviem meu histórico para aluno.ficticio@exemplo.com', documentId: 'secretaria', answer: 'O histórico foi enviado para o e-mail informado.' },
  { text: 'O RA 20260001 tem mensalidade em aberto?', documentId: 'financeiro', answer: 'Esse RA não tem mensalidade em aberto.' },
];

export const DOCUMENTS: Record<string, string> = {
  calendario: 'Calendário acadêmico',
  financeiro: 'Manual financeiro',
  bolsas: 'Edital de bolsas',
  biblioteca: 'Regras da biblioteca',
  secretaria: 'Guia da secretaria',
  regulamento: 'Regulamento geral',
  estagio: 'Normas de estágio',
  disciplinas: 'Catálogo de disciplinas',
};

const SUBJECTS = [
  'Cálculo I', 'Cálculo II', 'Álgebra Linear', 'Física Geral', 'Química Orgânica', 'Biologia Celular', 'Estatística', 'Programação Web',
  'Banco de Dados', 'Redes de Computadores', 'Sistemas Operacionais', 'Engenharia de Software', 'Inteligência Artificial', 'Compiladores',
  'Direito Civil', 'Direito Penal', 'Direito do Trabalho', 'Contabilidade', 'Microeconomia', 'Macroeconomia', 'Marketing', 'Gestão de Pessoas',
  'Logística', 'Psicologia Social', 'Neurociência', 'Sociologia', 'Antropologia', 'Filosofia', 'História do Brasil', 'Geopolítica',
  'Literatura Brasileira', 'Linguística', 'Didática', 'Anatomia', 'Fisiologia', 'Farmacologia', 'Epidemiologia', 'Nutrição Clínica',
  'Topografia', 'Hidráulica', 'Termodinâmica', 'Resistência dos Materiais', 'Desenho Técnico', 'Arquitetura Moderna', 'Urbanismo',
  'Fotografia', 'Roteiro', 'Teoria Musical', 'Ecologia', 'Geologia',
];
const ASPECTS: [string, (subject: string, n: number) => string][] = [
  ['Quem é o professor de', (s, n) => `O professor de ${s} é o docente nº ${n} do quadro.`],
  ['Qual a sala de', (s, n) => `${s} acontece na sala ${100 + n}.`],
  ['Quantos créditos vale', (s, n) => `${s} vale ${2 + (n % 5)} créditos.`],
  ['Quais os pré-requisitos de', (s, n) => `${s} exige ${n % 3} disciplina(s) anterior(es).`],
  ['Qual a bibliografia básica de', (s, n) => `${s} usa ${1 + (n % 4)} livro(s) básico(s).`],
  ['Em que dia é a prova final de', (s, n) => `A prova final de ${s} é no dia ${1 + (n % 28)} de junho.`],
  ['Quantas vagas tem a turma de', (s, n) => `A turma de ${s} tem ${30 + (n % 30)} vagas.`],
  ['Tem monitor em', (s, n) => (n % 2 ? `Sim, ${s} tem monitor.` : `Não, ${s} não tem monitor.`)],
];

export const UNIQUE = ASPECTS.flatMap(([start, answer], a) =>
  SUBJECTS.map((subject, s) => ({ text: `${start} ${subject}?`, documentId: 'disciplinas', answer: answer(subject, a * SUBJECTS.length + s) }))
);

const PERSONAL_SHARE = 0.02;

/** Gerador pseudoaleatório com semente (mulberry32): a mesma semente dá a mesma sequência. */
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function buildQuestions(size: number): LabQuestion[] {
  const random = seededRandom(size);
  const uniqueCount = Math.min(UNIQUE.length, Math.round(size * 0.4));
  const picked: Pick<LabQuestion, 'text' | 'documentId' | 'answer'>[] = shuffle([...UNIQUE], random).slice(0, uniqueCount);
  for (let i = 0; i < Math.round(size * PERSONAL_SHARE); i++) picked.push(PERSONAL_QUESTIONS[i % PERSONAL_QUESTIONS.length]);
  // Poucas perguntas usam poucos assuntos: senão, em 10, nenhuma se repetiria.
  const topics = TOPICS.slice(0, Math.max(2, Math.min(TOPICS.length, Math.round(size / 5))));
  while (picked.length < size) {
    const topic = topics[Math.floor(random() * topics.length)];
    const text = topic.phrasings[Math.floor(random() * topic.phrasings.length)];
    picked.push({ text, documentId: topic.documentId, answer: topic.answer });
  }
  const questions = shuffle(picked, random).map((q, index) => ({
    ...q,
    index,
    llmMs: Math.round(labConfig.llmMinMs + random() * Math.max(0, labConfig.llmMaxMs - labConfig.llmMinMs)),
    failedAttempts: 0,
  }));

  // Quantidade certa de falhas, em posições sorteadas.
  const failing = shuffle([...questions], random).slice(0, Math.max(1, Math.round(size * labConfig.failureRate)));
  const permanent = Math.round(failing.length * labConfig.permanentShare);
  failing.forEach((q, i) => {
    q.failedAttempts = i < permanent ? Infinity : 1 + Math.floor(random() * (labConfig.maxAttempts - 1));
  });
  return questions;
}
