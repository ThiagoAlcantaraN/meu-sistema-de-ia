import { afterAll, beforeAll, beforeEach, inject, vi } from 'vitest';
import { resetFakeApis } from './fakeApis';
import { assertLocalDatabase } from './localDatabase';
import { setTestEnv } from './testEnv';

setTestEnv(assertLocalDatabase(inject('databaseUrl')));

beforeEach(resetFakeApis);

beforeAll(async () => {
  // server/ só pode ser importado depois de setTestEnv: é na importação que ele lê o ambiente.
  const { pool } = await import('../../server/db/pool');
  const { runMigrations } = await import('../../server/db/migrate');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  await pool!.query('CREATE EXTENSION IF NOT EXISTS vector');
  await pool!.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  await runMigrations();
  // Cada arquivo de teste começa com as tabelas do RAG vazias.
  const { rows } = await pool!.query<{ name: string }>(
    "SELECT format('%I.%I', schemaname, tablename) AS name FROM pg_tables WHERE schemaname = 'rag'"
  );
  await pool!.query(`TRUNCATE ${rows.map((r) => r.name).join(', ')} CASCADE`);
});

afterAll(async () => {
  const { pool } = await import('../../server/db/pool');
  await pool!.end();
});
