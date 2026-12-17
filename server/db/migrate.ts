/**
 * Aplica as migrações SQL de db/migrations em ordem, uma vez cada.
 * Roda quando o servidor sobe; um advisory lock evita duas instâncias
 * migrando ao mesmo tempo. Cada migração roda numa transação.
 */
import fs from 'fs';
import path from 'path';
import { pool } from './pool';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'db', 'migrations');
const LOCK_ID = 7_310_442; // número arbitrário, fixo, do lock deste app

export async function runMigrations(): Promise<string[]> {
  if (!pool) return [];
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query('CREATE SCHEMA IF NOT EXISTS app');
    await client.query(`
      CREATE TABLE IF NOT EXISTS app.schema_migrations (
        name       text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ name: string }>('SELECT name FROM app.schema_migrations');
    const applied = new Set(rows.map((r) => r.name));
    const pending = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql') && !applied.has(f))
      .sort();

    for (const file of pending) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO app.schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`Migração aplicada: ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Falha na migração ${file}: ${(error as Error).message}`);
      }
    }
    return pending;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => undefined);
    client.release();
  }
}
