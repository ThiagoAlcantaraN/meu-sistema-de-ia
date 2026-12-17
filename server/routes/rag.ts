/**
 * API da pipeline de RAG (base vetorial no Postgres + pgvector).
 *
 * GET    /api/rag/status                     o que está configurado (banco, Cohere, Claude)
 * GET    /api/rag/documents                  documentos indexados
 * POST   /api/rag/documents                  ingere um documento (parse → chunks → embeddings)
 * POST   /api/rag/samples                    indexa os documentos de exemplo
 * GET    /api/rag/documents/:id              documento, parse e chunks
 * POST   /api/rag/documents/:id/reindex      refaz chunks e embeddings com novos parâmetros
 * DELETE /api/rag/documents/:id              remove o documento (e os chunks, em cascata)
 * GET    /api/rag/chunks/:id/embedding       vetor do chunk e os vizinhos mais próximos
 * POST   /api/rag/search                     busca híbrida + reranking
 * GET    /api/rag/evals/cases                casos de avaliação (golden set)
 * POST   /api/rag/evals/cases                cadastra um caso
 * DELETE /api/rag/evals/cases/:id            remove um caso (os de exemplo ficam)
 * GET    /api/rag/evals/runs                 rodadas de avaliação, da mais nova para a mais antiga
 * POST   /api/rag/evals/runs                 inicia uma rodada (em segundo plano)
 * GET    /api/rag/evals/runs/:id             rodada com o resultado de cada caso
 */
import { Router, type Request, type Response } from 'express';
import { ACCESS_PROFILES } from '../../src/shared/rbac/accessControl';
import { SAMPLE_DOCUMENTS } from '../../src/modules/rag/data/sampleDocuments';
import type { AccessProfile } from '../../src/shared/types/domain';
import { cohereConfigured } from '../ai/cohere';
import { claudeClient } from '../ai/claudeClient';
import { config } from '../config';
import { fromVector, pool } from '../db/pool';
import { rateLimit } from '../http/rateLimit';
import { getEvalRun, listEvalRuns, seedSampleEvalCases, startEvalRun } from '../rag/evals';
import { ingestDocument, reindexDocument, type IngestInput } from '../rag/ingest';
import { HYBRID_SEARCH_SQL, hybridSearch } from '../rag/search';

export const ragRouter = Router();

const MAX_DOCUMENT_BYTES = 200_000;
const MAX_UPLOADED_DOCUMENTS = 40;
const SOURCE_TYPES = ['md', 'txt', 'csv', 'json'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Limites por IP: o site é público e cada escrita ou busca chama a Cohere. */
const writeLimit = rateLimit({ windowMs: 60 * 60_000, max: 20 });
const searchLimit = rateLimit({ windowMs: 60 * 60_000, max: 120 });

const isProfile = (value: unknown): value is AccessProfile => ACCESS_PROFILES.includes(value as AccessProfile);
const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

/** Garante banco e Cohere antes das rotas que dependem deles. */
function requireReady(res: Response): boolean {
  if (!pool) {
    res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
    return false;
  }
  if (!cohereConfigured()) {
    res.status(503).json({ error: 'COHERE_API_KEY não configurada no servidor.' });
    return false;
  }
  return true;
}

function fail(res: Response, error: unknown, context: string) {
  const message = error instanceof Error ? error.message : 'erro desconhecido';
  console.error(`Erro em ${context}:`, message);
  res.status(502).json({ error: message });
}

ragRouter.get('/rag/status', async (_req, res) => {
  let database: 'ok' | 'not-configured' | 'error' = pool ? 'ok' : 'not-configured';
  let documents = 0;
  let chunks = 0;
  let detail: string | undefined;
  if (pool) {
    try {
      const { rows } = await pool.query<{ documents: string; chunks: string }>(
        'SELECT (SELECT count(*) FROM rag.documents) AS documents, (SELECT count(*) FROM rag.chunks) AS chunks'
      );
      documents = Number(rows[0].documents);
      chunks = Number(rows[0].chunks);
    } catch (error) {
      database = 'error';
      detail = (error as Error).message;
    }
  }
  res.json({
    database,
    databaseDetail: detail,
    cohere: cohereConfigured(),
    claude: Boolean(claudeClient),
    embeddingModel: config.cohereEmbedModel,
    embeddingDimensions: config.embeddingDimensions,
    rerankModel: config.cohereRerankModel,
    documents,
    chunks,
    hybridSearchSql: HYBRID_SEARCH_SQL,
  });
});

ragRouter.get('/rag/documents', async (_req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    const { rows } = await pool.query(`
      SELECT d.id, d.title, d.file_name, d.source_type, d.size_bytes, d.is_sample, d.created_at,
             d.chunk_size, d.chunk_overlap, d.default_access_profile, d.embedding_model,
             count(c.id)::int AS chunk_count
        FROM rag.documents d
        LEFT JOIN rag.chunks c ON c.document_id = d.id
       GROUP BY d.id
       ORDER BY d.is_sample DESC, d.created_at`);
    res.json({ documents: rows });
  } catch (error) {
    fail(res, error, 'GET /api/rag/documents');
  }
});

ragRouter.get('/rag/documents/:id', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  try {
    const doc = await pool.query('SELECT * FROM rag.documents WHERE id = $1', [req.params.id]);
    if (!doc.rows[0]) return res.status(404).json({ error: 'Documento não encontrado.' });
    const chunks = await pool.query(
      `SELECT id, chunk_index, section_heading, access_profile, content, overlap_chars,
              char_start, char_end, token_estimate, vector_dims(embedding) AS dimensions
         FROM rag.chunks WHERE document_id = $1 ORDER BY chunk_index`,
      [req.params.id]
    );
    res.json({ document: doc.rows[0], chunks: chunks.rows });
  } catch (error) {
    fail(res, error, 'GET /api/rag/documents/:id');
  }
});

function parseIngestBody(req: Request): IngestInput | string {
  const body = req.body ?? {};
  const rawContent = typeof body.rawContent === 'string' ? body.rawContent : '';
  if (!rawContent.trim()) return 'O documento está vazio.';
  if (Buffer.byteLength(rawContent) > MAX_DOCUMENT_BYTES) return 'O documento passa de 200 KB.';
  const sourceType = SOURCE_TYPES.includes(body.sourceType) ? body.sourceType : 'txt';
  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 160) : 'Documento';
  const fileName =
    typeof body.fileName === 'string' && body.fileName.trim() ? body.fileName.trim().slice(0, 160) : `${title}.${sourceType}`;
  return {
    title,
    fileName,
    sourceType,
    rawContent,
    defaultProfile: isProfile(body.defaultProfile) ? body.defaultProfile : 'Público Interno',
    chunkSize: clamp(body.chunkSize, 300, 1200, 650),
    chunkOverlap: clamp(body.chunkOverlap, 0, 250, 100),
  };
}

ragRouter.post('/rag/documents', writeLimit, async (req, res) => {
  if (!requireReady(res)) return;
  const input = parseIngestBody(req);
  if (typeof input === 'string') return res.status(400).json({ error: input });
  try {
    const { rows } = await pool!.query<{ n: string }>('SELECT count(*) AS n FROM rag.documents WHERE NOT is_sample');
    if (Number(rows[0].n) >= MAX_UPLOADED_DOCUMENTS) {
      return res.status(409).json({ error: 'Limite de documentos enviados atingido. Remova algum para enviar outro.' });
    }
    const result = await ingestDocument(input);
    res.status(result.created ? 201 : 200).json(result);
  } catch (error) {
    fail(res, error, 'POST /api/rag/documents');
  }
});

ragRouter.post('/rag/samples', writeLimit, async (_req, res) => {
  if (!requireReady(res)) return;
  try {
    const ids: string[] = [];
    for (const sample of SAMPLE_DOCUMENTS) {
      const sourceType = sample.sourceType === 'pdf-simulado' ? 'txt' : sample.sourceType;
      const result = await ingestDocument({
        title: sample.title,
        fileName: sample.fileName,
        sourceType,
        rawContent: sample.rawContent,
        defaultProfile: 'Público Interno',
        chunkSize: 650,
        chunkOverlap: 100,
        isSample: true,
      });
      ids.push(result.id);
    }
    // Os exemplos vêm com o conjunto de avaliação deles.
    await seedSampleEvalCases();
    res.json({ ids });
  } catch (error) {
    fail(res, error, 'POST /api/rag/samples');
  }
});

ragRouter.post('/rag/documents/:id/reindex', writeLimit, async (req, res) => {
  if (!requireReady(res)) return;
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  try {
    const found = await reindexDocument(req.params.id, {
      chunkSize: clamp(req.body?.chunkSize, 300, 1200, 650),
      chunkOverlap: clamp(req.body?.chunkOverlap, 0, 250, 100),
      defaultProfile: isProfile(req.body?.defaultProfile) ? req.body.defaultProfile : 'Público Interno',
    });
    if (!found) return res.status(404).json({ error: 'Documento não encontrado.' });
    res.json({ id: req.params.id });
  } catch (error) {
    fail(res, error, 'POST /api/rag/documents/:id/reindex');
  }
});

ragRouter.delete('/rag/documents/:id', writeLimit, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  try {
    const { rowCount } = await pool.query('DELETE FROM rag.documents WHERE id = $1 AND NOT is_sample', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Documento não encontrado (os exemplos não podem ser removidos).' });
    res.status(204).end();
  } catch (error) {
    fail(res, error, 'DELETE /api/rag/documents/:id');
  }
});

ragRouter.get('/rag/chunks/:id/embedding', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Chunk não encontrado.' });
  try {
    const chunk = await pool.query<{ embedding: string; document_id: string }>(
      'SELECT embedding::text AS embedding, document_id FROM rag.chunks WHERE id = $1',
      [req.params.id]
    );
    if (!chunk.rows[0]) return res.status(404).json({ error: 'Chunk não encontrado.' });
    // Vizinhos mais próximos no mesmo documento, pela distância de cosseno do pgvector.
    const neighbours = await pool.query(
      `SELECT n.id, n.chunk_index, n.section_heading, 1 - (n.embedding <=> c.embedding) AS similarity
         FROM rag.chunks c
         JOIN rag.chunks n ON n.document_id = c.document_id AND n.id <> c.id
        WHERE c.id = $1
        ORDER BY n.embedding <=> c.embedding
        LIMIT 3`,
      [req.params.id]
    );
    res.json({
      embedding: fromVector(chunk.rows[0].embedding),
      neighbours: neighbours.rows.map((r) => ({ ...r, similarity: Number(r.similarity) })),
    });
  } catch (error) {
    fail(res, error, 'GET /api/rag/chunks/:id/embedding');
  }
});

ragRouter.post('/rag/search', searchLimit, async (req, res) => {
  if (!requireReady(res)) return;
  const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 500) : '';
  if (!query) return res.status(400).json({ error: 'Digite uma pergunta.' });
  const documentId = typeof req.body?.documentId === 'string' && UUID.test(req.body.documentId) ? req.body.documentId : null;
  try {
    const result = await hybridSearch({
      query,
      accessProfile: isProfile(req.body?.accessProfile) ? req.body.accessProfile : 'Público Interno',
      documentId,
      topN: clamp(req.body?.topN, 1, 8, 4),
    });
    res.json(result);
  } catch (error) {
    fail(res, error, 'POST /api/rag/search');
  }
});

const evalLimit = rateLimit({ windowMs: 60 * 60_000, max: 6 });

ragRouter.get('/rag/evals/cases', async (_req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    const { rows } = await pool.query(
      `SELECT id, question, access_profile, expected_evidence, kind, is_sample, created_at
         FROM rag.eval_cases ORDER BY is_sample DESC, kind, created_at`
    );
    res.json({ cases: rows });
  } catch (error) {
    fail(res, error, 'GET /api/rag/evals/cases');
  }
});

ragRouter.post('/rag/evals/cases', writeLimit, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 300) : '';
  const evidence = typeof req.body?.expectedEvidence === 'string' ? req.body.expectedEvidence.trim().slice(0, 300) : '';
  const kind = req.body?.kind === 'restricted' ? 'restricted' : 'relevant';
  if (!question || evidence.length < 4) {
    return res.status(400).json({ error: 'Informe a pergunta e um trecho de evidência (ao menos 4 caracteres).' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO rag.eval_cases (question, access_profile, expected_evidence, kind)
       VALUES ($1, $2, $3, $4) ON CONFLICT (question) DO NOTHING RETURNING id`,
      [question, isProfile(req.body?.accessProfile) ? req.body.accessProfile : 'Público Interno', evidence, kind]
    );
    if (!rows[0]) return res.status(409).json({ error: 'Já existe um caso com essa pergunta.' });
    res.status(201).json({ id: rows[0].id });
  } catch (error) {
    fail(res, error, 'POST /api/rag/evals/cases');
  }
});

ragRouter.delete('/rag/evals/cases/:id', writeLimit, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Caso não encontrado.' });
  try {
    const { rowCount } = await pool.query('DELETE FROM rag.eval_cases WHERE id = $1 AND NOT is_sample', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Caso não encontrado (os de exemplo não podem ser removidos).' });
    res.status(204).end();
  } catch (error) {
    fail(res, error, 'DELETE /api/rag/evals/cases/:id');
  }
});

ragRouter.get('/rag/evals/runs', async (_req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    res.json({ runs: await listEvalRuns() });
  } catch (error) {
    fail(res, error, 'GET /api/rag/evals/runs');
  }
});

ragRouter.post('/rag/evals/runs', evalLimit, async (req, res) => {
  if (!requireReady(res)) return;
  try {
    const result = await startEvalRun(typeof req.body?.label === 'string' ? req.body.label : null);
    if ('error' in result) return res.status(409).json(result);
    res.status(202).json(result);
  } catch (error) {
    fail(res, error, 'POST /api/rag/evals/runs');
  }
});

ragRouter.get('/rag/evals/runs/:id', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Rodada não encontrada.' });
  try {
    const run = await getEvalRun(req.params.id);
    if (!run) return res.status(404).json({ error: 'Rodada não encontrada.' });
    res.json(run);
  } catch (error) {
    fail(res, error, 'GET /api/rag/evals/runs/:id');
  }
});
