/**
 * A fila de documentos a indexar, no próprio Postgres (rag.jobs).
 *
 *   rota → rag.jobs (waiting) → worker (processing) ─┬─ done
 *                                                    ├─ falhou: espera e volta para a fila
 *                                                    └─ falhou 3 vezes: dead (a DLQ)
 *
 * Quem envia recebe a resposta na hora. O worker pega um documento por vez, na
 * ordem de chegada: gerar embeddings é o passo lento e pago, e assim dez envios
 * juntos não viram dez rajadas na Cohere.
 *
 * - Nada se perde se o servidor reiniciar: o trabalho está no banco, e ao subir o
 *   worker continua de onde parou (startDocumentWorker).
 * - Entrega "pelo menos uma vez": se o servidor cair no meio, o prazo do trabalho
 *   vence e ele é refeito. Refazer é seguro: ingestDocument reconhece o conteúdo.
 * - FOR UPDATE SKIP LOCKED: dois servidores nunca pegam o mesmo documento.
 */
import type { DocumentJob, DocumentQueueState, JobEvent, JobEventType, JobResult } from '../../src/shared/types/pipelineQueue';
import { config } from '../config';
import { pool } from '../db/pool';
import { ingestDocument, reindexDocument, type ChunkingParams, type IngestInput, type OnStage } from './ingest';
import { releaseQuota } from './quota';
import { metered } from './usage';

export const MAX_ATTEMPTS = 3;
/** Cada etapa renova o prazo; a mais longa é gerar os embeddings de um documento de 1 MB. */
const LEASE = '5 minutes';
const HISTORY = 40;

type Payload = { kind: 'index'; input: IngestInput } | { kind: 'reindex'; documentId: string; params: ChunkingParams };
export type NewJob = Payload & { title: string };

interface JobRow {
  id: string;
  title: string;
  payload: Payload;
  attempts: number;
  quota_id: string | null;
}

const event = (type: JobEventType, note?: string): JobEvent => ({ at: new Date().toISOString(), type, ...(note ? { note } : {}) });

/** Põe os documentos na fila, na ordem recebida, e devolve os ids dos trabalhos. */
export async function enqueueDocuments(jobs: NewJob[], quotaId: string | null): Promise<string[]> {
  const ids: string[] = [];
  const client = await pool!.connect();
  try {
    await client.query('BEGIN');
    for (const [i, { title, ...payload }] of jobs.entries()) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO rag.jobs (kind, title, payload, quota_id, document_id, events)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          payload.kind,
          title,
          JSON.stringify(payload),
          // Um pedido com vários documentos gasta um uso só.
          i === 0 ? quotaId : null,
          payload.kind === 'reindex' ? payload.documentId : null,
          JSON.stringify([event('entrou')]),
        ]
      );
      ids.push(rows[0].id);
    }
    await client.query("DELETE FROM rag.jobs WHERE finished_at < now() - interval '90 days'");
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  startDocumentWorker();
  return ids;
}

// ---------------------------------------------------------------------------
// O worker
// ---------------------------------------------------------------------------

let working = false;
let again = false;
let timer: NodeJS.Timeout | null = null;

/** Acorda o worker, se estiver parado. Sem trabalho, ele dorme sem consultar o banco. */
export function startDocumentWorker() {
  if (!pool) return;
  again = true;
  if (working) return;
  working = true;
  void drain()
    .catch((error) => {
      console.error('Worker de documentos parou, volta em 10 s:', (error as Error).message);
      if (timer) clearTimeout(timer);
      timer = setTimeout(startDocumentWorker, 10_000);
      timer.unref();
    })
    .finally(() => {
      working = false;
      // Chegou trabalho entre a última consulta e aqui.
      if (again) startDocumentWorker();
    });
}

async function drain() {
  while (again) {
    again = false;
    for (let job = await claim(); job; job = await claim()) await work(job);
  }
  await wakeForRetry();
}

/** Pega o próximo da fila, ou um que ficou sem dono porque o servidor caiu. */
async function claim(): Promise<JobRow | null> {
  const { rows } = await pool!.query<JobRow>(
    `UPDATE rag.jobs
        SET status = 'processing', attempts = attempts + 1,
            lease_until = now() + interval '${LEASE}', events = events || $1::jsonb
      WHERE id = (SELECT id FROM rag.jobs
                   WHERE (status = 'waiting' AND run_after <= now())
                      OR (status = 'processing' AND lease_until < now())
                   ORDER BY seq
                   LIMIT 1
                     FOR UPDATE SKIP LOCKED)
      RETURNING id, title, payload, attempts, quota_id`,
    [JSON.stringify([event('pegou')])]
  );
  return rows[0] ?? null;
}

/** Há documento esperando a hora de tentar de novo? Marca quando acordar. */
async function wakeForRetry() {
  if (timer) clearTimeout(timer);
  timer = null;
  const { rows } = await pool!.query<{ ms: number | null }>(
    `SELECT (extract(epoch FROM min(CASE WHEN status = 'waiting' THEN run_after ELSE lease_until END) - now()) * 1000)::float8 AS ms
       FROM rag.jobs WHERE status IN ('waiting', 'processing')`
  );
  if (rows[0].ms === null) return;
  timer = setTimeout(startDocumentWorker, Math.max(50, rows[0].ms + 20));
  timer.unref();
}

/** `attempts` na condição: um worker que perdeu o prazo não escreve por cima de quem assumiu. */
const OWNED = "id = $1 AND attempts = $2 AND status = 'processing'";

async function work(job: JobRow) {
  const onStage: OnStage = async (stage, note) => {
    await pool!.query(`UPDATE rag.jobs SET events = events || $3::jsonb, lease_until = now() + interval '${LEASE}' WHERE ${OWNED}`, [
      job.id,
      job.attempts,
      JSON.stringify([event(stage, note)]),
    ]);
  };
  try {
    if (job.attempts > MAX_ATTEMPTS) throw new Error('O servidor caiu em todas as tentativas.');
    const { documentId, result, spent } = await metered({ operation: 'ingest', source: 'pipeline' }, () => execute(job.payload, onStage));
    await pool!.query(
      `UPDATE rag.jobs SET status = 'done', payload = NULL, lease_until = NULL, finished_at = now(),
              document_id = $3, result = $4, events = events || $5::jsonb WHERE ${OWNED}`,
      [
        job.id,
        job.attempts,
        documentId,
        JSON.stringify(result),
        JSON.stringify([event('pronto', spent ? undefined : result.version ? 'Já estava no banco: nada foi refeito.' : 'O documento não existe mais.')]),
      ]
    );
    // Só na 1ª tentativa: numa repetição, "já estava no banco" pode ser o trabalho que ela mesma gravou.
    if (!spent && job.attempts === 1) await releaseQuota(job.quota_id);
  } catch (error) {
    await fail(job, error as Error);
  }
}

async function execute(payload: Payload, onStage: OnStage): Promise<{ documentId: string | null; result: JobResult; spent: boolean }> {
  if (payload.kind === 'reindex') {
    const chunks = await reindexDocument(payload.documentId, payload.params, onStage);
    return { documentId: chunks === null ? null : payload.documentId, result: { created: false, chunks: chunks ?? undefined }, spent: chunks !== null };
  }
  const r = await ingestDocument(payload.input, onStage);
  return { documentId: r.id, result: { created: r.created, version: r.version, chunks: r.stats?.chunks }, spent: r.created };
}

async function fail(job: JobRow, error: Error) {
  console.error(`Documento "${job.title}" falhou na tentativa ${job.attempts}:`, error.message);
  // A mensagem original pode ter detalhes do servidor: fica no log, e a tela recebe a categoria.
  const what = error.message.startsWith('Cohere ') ? 'A Cohere não gerou os embeddings' : 'Erro ao indexar';
  const last = job.attempts >= MAX_ATTEMPTS;
  const waitMs = config.queueRetryMs * 4 ** (job.attempts - 1);
  const events = last
    ? [event('falhou', `${what}.`), event('dlq', `Falhou nas ${MAX_ATTEMPTS} tentativas.`)]
    : [event('falhou', `${what}. Volta para a fila e tenta de novo.`)];
  await pool!.query(
    `UPDATE rag.jobs SET status = $3, lease_until = NULL, events = events || $4::jsonb,
            run_after = now() + make_interval(secs => $5),
            payload = CASE WHEN $3 = 'dead' THEN NULL ELSE payload END,
            finished_at = CASE WHEN $3 = 'dead' THEN now() END
      WHERE ${OWNED}`,
    [job.id, job.attempts, last ? 'dead' : 'waiting', JSON.stringify(events), waitMs / 1000]
  );
  if (last) await releaseQuota(job.quota_id);
}

// ---------------------------------------------------------------------------
// Para a tela
// ---------------------------------------------------------------------------

export async function documentQueueState(): Promise<DocumentQueueState> {
  const { rows } = await pool!.query(
    `SELECT id, kind, title, status, attempts, document_id, result, events FROM rag.jobs ORDER BY seq DESC LIMIT ${HISTORY}`
  );
  const jobs: DocumentJob[] = rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    status: r.status,
    attempts: r.attempts,
    documentId: r.document_id,
    result: r.result,
    events: r.events,
  }));
  return { now: new Date().toISOString(), workers: 1, maxAttempts: MAX_ATTEMPTS, jobs };
}

export async function pendingDocuments(): Promise<number> {
  const { rows } = await pool!.query<{ n: number }>("SELECT count(*)::int AS n FROM rag.jobs WHERE status IN ('waiting', 'processing') AND kind = 'index'");
  return rows[0].n;
}
