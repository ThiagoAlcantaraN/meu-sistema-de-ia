/**
 * Perguntas sobre este projeto e os fatos com que a correção confere a resposta.
 * O conteúdo é pessoal: fica no banco (scripts/load-defense.ts), não no código.
 */
import { requirePool } from './db';

export interface DefenseQuestion {
  id: string;
  theme: string;
  question: string;
  /** Tempo de fala que cabe numa entrevista. */
  seconds: number;
  facts: string[];
  /** O que o entrevistador pergunta em seguida. */
  followUp: string;
}

export async function listDefense(): Promise<DefenseQuestion[]> {
  const { rows } = await requirePool().query<{ data: DefenseQuestion }>('SELECT data FROM study.defense ORDER BY position');
  return rows.map((r) => r.data);
}
