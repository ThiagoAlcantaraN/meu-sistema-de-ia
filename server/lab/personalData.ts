/**
 * Pergunta com dado pessoal não entra no cache compartilhado: a resposta vale
 * só para aquela pessoa. São regras só do laboratório, que não importa nada da
 * pipeline real. Na dúvida, trata como pessoal: o custo é uma chamada a mais.
 */
const PATTERNS = [
  /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, // CPF
  /\b(?:\d[ .-]?){13,19}\b/, // cartão
  /[^\s@]+@[^\s@]+\.[^\s@]+/, // e-mail
  /(?:\(\d{2}\)|\b\d{2})\s?9?\d{4}[-\s]?\d{4}\b/, // telefone com DDD
  /\b(?:ra|matr[ií]cula)\s*(?:n[ºo°.]*\s*)?:?\s*\d{4,}/i, // registro do aluno
];

export const hasPersonalData = (text: string) => PATTERNS.some((pattern) => pattern.test(text));
