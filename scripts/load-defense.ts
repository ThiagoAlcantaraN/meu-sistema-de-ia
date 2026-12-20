/** Carrega private/defense.json (fora do git) em study.defense: npx tsx scripts/load-defense.ts */
import 'dotenv/config';
import fs from 'node:fs';
import { runMigrations } from '../server/db/migrate';
import { requirePool } from '../server/study/db';

const questions = JSON.parse(fs.readFileSync('private/defense.json', 'utf8')) as Array<{ id: string }>;
await runMigrations();
const db = requirePool();
await db.query(
  `INSERT INTO study.defense (id, position, data)
   SELECT q->>'id', n, q FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(q, n)
   ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position, data = EXCLUDED.data`,
  [JSON.stringify(questions)]
);
console.log(`${questions.length} perguntas carregadas.`);
await db.end();
