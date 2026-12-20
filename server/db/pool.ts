/**
 * Conexão com o PostgreSQL (pgvector). Só existe se DATABASE_URL estiver
 * definida; sem ela, as rotas do RAG respondem 503 explicando o que falta.
 */
import pg from 'pg';
import { config } from '../config';

function withoutSslMode(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete('sslmode');
    return parsed.toString();
  } catch {
    return url;
  }
}

/** Banco na própria máquina (testes e CI): o tráfego não sai dela, então não há TLS. */
const isLocal = /^postgres(ql)?:\/\/[^/]*@(localhost|127\.0\.0\.1)[:/]/.test(config.databaseUrl);

export const pool = config.databaseUrl
  ? new pg.Pool({
      // O TLS é configurado abaixo (certificado sempre verificado). Por isso o
      // sslmode da URL é ignorado: evita a ambiguidade entre libpq e o driver pg.
      connectionString: withoutSslMode(config.databaseUrl),
      // O Azure exige TLS. O certificado é validado pela cadeia pública padrão.
      ssl: isLocal ? false : { rejectUnauthorized: true },
      max: 5,
      idleTimeoutMillis: 30_000,
    })
  : null;

pool?.on('error', (error) => console.error('Erro inesperado no pool do Postgres:', error.message));

/** Converte um embedding para o formato de texto do pgvector: [0.1,0.2,...]. */
export const toVector = (values: number[]) => `[${values.join(',')}]`;

/** Lê um vector do pgvector (o driver devolve como texto "[...]"). */
export const fromVector = (value: string): number[] => JSON.parse(value);
