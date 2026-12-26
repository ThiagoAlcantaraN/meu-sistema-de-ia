/** Sem acento, em minúsculas e sem pontuação. `<`, `>`, `=`, `%`, `+` e `#` ficam: mudam a pergunta. */
export const normalizeQuestion = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}<>=%+#\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
