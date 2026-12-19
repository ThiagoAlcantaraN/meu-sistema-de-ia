import { pool } from '../db/pool';

/** Erro com o status HTTP que a rota devolve; a mensagem aparece para mim na tela. */
export class StudyError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

export function requirePool() {
  if (!pool) throw new StudyError('O banco não está configurado.', 503);
  return pool;
}
