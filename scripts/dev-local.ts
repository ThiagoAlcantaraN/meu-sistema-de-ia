/**
 * O site inteiro com um banco descartável: nasce vazio, vive neste computador e
 * some ao parar. Serve para testar um documento sem gravar nada no banco de
 * produção, que é público pelo site. A IA continua sendo a de verdade: o texto
 * vai para a Cohere (embeddings) e os trechos da resposta vão para o Claude.
 *
 * Rodar: npm run dev:local
 */
import { startLocalDatabase } from '../tests/support/localDatabase';

const database = await startLocalDatabase();
// Antes de importar o servidor: é na importação que ele lê o ambiente.
process.env.DATABASE_URL = database.url;

const { pool } = await import('../server/db/pool');
await pool!.query('CREATE EXTENSION IF NOT EXISTS vector');
await pool!.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
await import('../server/index');
console.log('Banco descartável: o que você indexar aqui some quando o servidor parar.');
