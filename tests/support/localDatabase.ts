/**
 * Banco descartável para os testes e para os evals do CI.
 *
 * - Com TEST_DATABASE_URL (é assim no CI), usa esse Postgres.
 * - Sem ela, sobe um Postgres com pgvector dentro do próprio Node (PGlite):
 *   `npm test` funciona sem instalar nada.
 *
 * Os testes apagam tabelas, e o banco do projeto é o mesmo no computador e em
 * produção. Por isso aqui só entra endereço local, e DATABASE_URL nunca é lida.
 */
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

export function assertLocalDatabase(url: string): string {
  const { hostname } = new URL(url);
  if (!LOCAL_HOSTS.includes(hostname)) {
    throw new Error(`Recusado: testes só rodam em banco local, e TEST_DATABASE_URL aponta para "${hostname}".`);
  }
  return url;
}

export async function startLocalDatabase(): Promise<{ url: string; stop: () => Promise<void> }> {
  const external = process.env.TEST_DATABASE_URL?.trim();
  if (external) return { url: assertLocalDatabase(external), stop: async () => undefined };

  const { PGlite } = await import('@electric-sql/pglite');
  const { vector } = await import('@electric-sql/pglite-pgvector');
  const { pg_trgm } = await import('@electric-sql/pglite/contrib/pg_trgm');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');

  const db = await PGlite.create({ extensions: { vector, pg_trgm } });
  const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0, maxConnections: 10 });
  await server.start();
  return {
    url: `postgres://postgres:postgres@${server.getServerConn()}/postgres`,
    stop: async () => {
      await server.stop();
      await db.close();
    },
  };
}
