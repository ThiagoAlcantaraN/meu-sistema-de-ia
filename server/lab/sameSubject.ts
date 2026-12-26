/**
 * A segunda opinião do cache semântico. Similaridade alta não prova que duas
 * perguntas pedem a mesma coisa: "prova final de Cálculo I" e "de Cálculo II"
 * ficam em 0,97. No cache real quem decide é o Haiku; aqui, onde não se chama
 * API, é este vocabulário, escrito para as perguntas do laboratório.
 *
 * Na dúvida recusa: o custo é uma chamada a mais, e não uma resposta errada.
 */
import { normalizeQuestion } from './normalize';

type Vocabulary = Record<string, RegExp>;

const SUBJECT: Vocabulary = {
  rematricula: /rematricul|renovar a matricul/,
  matricula: /\bmatricul/,
  trancamento: /\btranc/,
  aulas: /\baulas?\b|semestre letivo/,
  mensalidade: /mensalidade/,
  multa: /\bmulta|\batras/,
  boleto: /boleto/,
  monitoria: /\bmonitor/,
  iniciacao: /iniciacao cientifica/,
  biblioteca: /biblioteca|\blivros?\b/,
  secretaria: /secretaria/,
  historico: /historico/,
  diploma: /diploma/,
  frequencia: /frequencia|\bfaltas?\b|presenca/,
  nota: /\bnotas?\b|\bmedia\b/,
  estagio: /\bestagio/,
  complementares: /complementar/,
};
const REQUEST: Vocabulary = {
  quantidade: /quantos livros|limite de livros/,
  duracao: /quantos dias|devolucao|tempo dura/,
  horario: /\bhorario|que horas/,
  professor: /\bprofessor/,
  sala: /\bsala\b/,
  creditos: /\bcreditos?\b/,
  requisitos: /pre requisito/,
  bibliografia: /bibliografia/,
  prova: /\bprova\b/,
  vagas: /\bvagas?\b/,
};
const MOMENT: Vocabulary = {
  inicio: /\bcomec|\binicio\b/,
  fim: /\btermin|\bacab|\bultimo\b/,
};

const terms = (text: string, vocabulary: Vocabulary) => {
  const found = Object.keys(vocabulary).filter((name) => vocabulary[name].test(text));
  // "Renovar a matrícula" é só rematrícula.
  return found.includes('rematricula') ? found.filter((f) => f !== 'matricula') : found;
};
/** Nomes próprios e números, que o vocabulário não conhece: "Cálculo II", "2026". */
const names = (text: string) =>
  text
    .split(/\s+/)
    .slice(1)
    .filter((word) => /^\p{Lu}|\d/u.test(word))
    .map(normalizeQuestion)
    .sort();
const equal = (a: string[], b: string[]) => a.length === b.length && a.every((value, i) => value === b[i]);

export function sameSubject(a: string, b: string): boolean {
  const [na, nb] = [normalizeQuestion(a), normalizeQuestion(b)];
  const [subjectA, subjectB] = [terms(na, SUBJECT), terms(nb, SUBJECT)];
  const [requestA, requestB] = [terms(na, REQUEST), terms(nb, REQUEST)];
  // Nada reconhecido: não há como garantir.
  if (subjectA.length + requestA.length === 0) return false;
  if (!equal(subjectA, subjectB) || !equal(requestA, requestB) || !equal(names(a), names(b))) return false;
  const [momentA, momentB] = [terms(na, MOMENT), terms(nb, MOMENT)];
  return !momentA.length || !momentB.length || momentA.some((m) => momentB.includes(m));
}
