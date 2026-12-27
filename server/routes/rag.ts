/**
 * API da pipeline de RAG (base vetorial no Postgres + pgvector).
 *
 * GET    /api/rag/status                     o que está configurado (banco, Cohere, Claude)
 * GET    /api/rag/documents                  documentos indexados
 * POST   /api/rag/extract-pdf                extrai o texto de um PDF (unpdf) para a ingestão
 * POST   /api/rag/documents                  põe um documento na fila de indexação (202)
 * POST   /api/rag/samples                    põe os documentos de exemplo na fila
 * GET    /api/rag/queue/documents            a fila de documentos: quem espera, quem está no worker e os últimos
 * GET    /api/rag/queue/questions            a fila de perguntas: em andamento e as últimas
 * GET    /api/rag/cache                      as perguntas com resposta guardada
 * POST   /api/rag/reindex                    põe na fila os documentos marcados, para refazer (só o dono)
 * GET    /api/rag/documents/:id              documento, parse e chunks
 * POST   /api/rag/documents/:id/reindex      põe na fila para refazer com novos parâmetros (só o dono)
 * PATCH  /api/rag/documents/:id              marca ou desmarca o documento para consulta (só o dono)
 * PATCH  /api/rag/documents/:id/access       muda quem vê uma seção do documento (só o dono)
 * DELETE /api/rag/documents/:id              remove o documento e os chunks, em cascata (só o dono)
 * GET    /api/rag/quota                      quantas análises e avaliações quem está vendo ainda pode fazer
 * GET    /api/rag/chunks/:id/embedding       vetor do chunk e os vizinhos mais próximos
 * POST   /api/rag/search                     busca híbrida + reranking
 * GET    /api/rag/graph                      o grafo do LangGraph (Mermaid)
 * GET    /api/rag/ask-runs                   rastro das últimas perguntas no grafo
 * POST   /api/rag/ask-runs/:id/feedback      o voto de quem perguntou (1, -1 ou null)
 * GET    /api/rag/metrics                    indicadores das perguntas (latência, custo, qualidade)
 * POST   /api/rag/ask                        pergunta ao agente: busca no banco + resposta do Claude
 * GET    /api/rag/costs                      custo por modelo e comparação sem roteamento
 * POST   /api/rag/costs/reset                zera a soma a partir de agora, sem apagar o histórico (só o dono)
 * GET    /api/rag/evals/cases                casos de avaliação (golden set)
 * POST   /api/rag/evals/cases                cadastra um caso
 * DELETE /api/rag/evals/cases/:id            remove um caso (os de exemplo ficam)
 * GET    /api/rag/evals/runs                 rodadas de avaliação, da mais nova para a mais antiga
 * POST   /api/rag/evals/runs                 inicia uma rodada (em segundo plano)
 * GET    /api/rag/evals/runs/:id             rodada com o resultado de cada caso
 * POST   /api/rag/evals/runs/:id/review      o dono marca se a resposta acertou (true, false ou null)
 *
 * Análises de documento e rodadas de avaliação contam na cota de server/rag/quota.ts.
 */
import express, { Router, type Request, type Response } from 'express';
import { ACCESS_PROFILES } from '../../src/shared/rbac/accessControl';
import type { AskStreamEvent } from '../../src/shared/types/askStream';
import type { AccessProfile } from '../../src/shared/types/domain';
import { cohereConfigured } from '../ai/cohere';
import { claudeClient } from '../ai/claudeClient';
import { config } from '../config';
import { fromVector, pool } from '../db/pool';
import { rateLimit } from '../http/rateLimit';
import { AnswerError, generateGroundedAnswer } from '../ai/answer';
import { getEvalRun, listEvalRuns, reviewAnswer, seedSampleEvalCases, startEvalRun } from '../rag/evals';
import { GOLDEN_VERSIONS } from '../../src/modules/rag/data/goldenAnswers';
import { documentQueueState, enqueueDocuments, pendingDocuments } from '../rag/documentQueue';
import { sampleInputs, setSectionAccess, type IngestInput } from '../rag/ingest';
import { questionQueueState } from '../rag/questionQueue';
import { openEventStream, wantsEventStream } from '../http/eventStream';
import { maskSensitiveData, type GuardrailReport } from '../rag/guardrails';
import { cacheEntries, cacheStats, purgeAnswers } from '../rag/answerCache';
import { LARGE_MODEL, SMALL_MODEL, askGraphMermaid, listAskRuns, runAskGraph } from '../rag/askGraph';
import { askMetrics, saveFeedback } from '../rag/askMetrics';
import { lastCostReset, metered, resetCosts, usageSummary } from '../rag/usage';
import { MAX_CHUNK_CHARS, MAX_OVERLAP_CHARS, MIN_CHUNK_CHARS } from '../../src/modules/rag/engine/chunkSize';
import { MAX_PDF_BYTES, PdfError, extractPdfText } from '../rag/pdf';
import { usdToBrl } from '../ai/exchangeRate';
import { BASELINE_MODEL, MODEL_PRICES, PRICE_TABLE, PRICES_CHECKED_AT } from '../ai/pricing';
import { actorOf, quotaStatus, requireOwner, takeQuota } from '../rag/quota';
import { HYBRID_SEARCH_SQL, hybridSearch, listQueries, loadStoredQuery, type QuerySource } from '../rag/search';

export const ragRouter = Router();

/** Texto de um documento: 1 MB dá mais de 300 páginas e uns US$ 0,04 de embeddings. */
const MAX_DOCUMENT_BYTES = 1_000_000;
const MAX_UPLOADED_DOCUMENTS = 40;
const SOURCE_TYPES = ['md', 'txt', 'csv', 'json', 'pdf'] as const;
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
  let activeDocuments = 0;
  let chunks = 0;
  let detail: string | undefined;
  if (pool) {
    try {
      const { rows } = await pool.query<{ documents: string; active: string; chunks: string }>(
        `SELECT (SELECT count(*) FROM rag.documents) AS documents,
                (SELECT count(*) FROM rag.documents WHERE active) AS active,
                (SELECT count(*) FROM rag.chunks) AS chunks`
      );
      documents = Number(rows[0].documents);
      activeDocuments = Number(rows[0].active);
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
    activeDocuments,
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
             d.version, d.active, count(c.id)::int AS chunk_count
        FROM rag.documents d
        LEFT JOIN rag.chunks c ON c.document_id = d.id
       GROUP BY d.id
       ORDER BY lower(d.file_name), d.version DESC`);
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
              char_start, char_end, token_estimate, vector_dims(embedding) AS dimensions,
              (embedding::real[])[1:4] AS embedding_preview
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
  if (Buffer.byteLength(rawContent) > MAX_DOCUMENT_BYTES) return 'O documento passa de 1 MB de texto.';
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
    chunkSize: clamp(body.chunkSize, MIN_CHUNK_CHARS, MAX_CHUNK_CHARS, 650),
    chunkOverlap: clamp(body.chunkOverlap, 0, MAX_OVERLAP_CHARS, 100),
  };
}

/** Recebe o PDF em bytes e devolve o texto; a ingestão segue por POST /rag/documents. */
ragRouter.post(
  '/rag/extract-pdf',
  writeLimit,
  express.raw({ type: 'application/pdf', limit: MAX_PDF_BYTES }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body)) return res.status(415).json({ error: 'Envie o arquivo como application/pdf.' });
    try {
      const result = await extractPdfText(req.body);
      if (Buffer.byteLength(result.text) > MAX_DOCUMENT_BYTES) {
        return res.status(413).json({ error: 'O texto deste PDF passa de 1 MB. Envie um PDF menor.' });
      }
      res.json(result);
    } catch (error) {
      if (error instanceof PdfError) return res.status(422).json({ error: error.message });
      fail(res, error, 'POST /api/rag/extract-pdf');
    }
  }
);

ragRouter.post('/rag/documents', writeLimit, async (req, res) => {
  if (!requireReady(res)) return;
  const input = parseIngestBody(req);
  if (typeof input === 'string') return res.status(400).json({ error: input });
  try {
    const { rows } = await pool!.query<{ n: string }>('SELECT count(*) AS n FROM rag.documents WHERE NOT is_sample');
    if (Number(rows[0].n) + (await pendingDocuments()) >= MAX_UPLOADED_DOCUMENTS) {
      return res.status(409).json({ error: 'Limite de documentos enviados atingido. Remova algum para enviar outro.' });
    }
    const quota = await takeQuota('document', actorOf(req));
    if (!quota.ok) return res.status(429).json({ error: quota.message });
    try {
      // A partir daqui é o worker: se falhar de vez ou o conteúdo for repetido, ele devolve a cota.
      const [jobId] = await enqueueDocuments([{ kind: 'index', title: input.title, input }], quota.id);
      res.status(202).json({ jobId });
    } catch (error) {
      await quota.release();
      throw error;
    }
  } catch (error) {
    fail(res, error, 'POST /api/rag/documents');
  }
});

ragRouter.post('/rag/samples', writeLimit, async (req, res) => {
  if (!requireReady(res)) return;
  try {
    const quota = await takeQuota('document', actorOf(req));
    if (!quota.ok) return res.status(429).json({ error: quota.message });
    const jobs = sampleInputs().map((input) => ({ kind: 'index' as const, title: input.title, input }));
    const jobIds = await enqueueDocuments(jobs, quota.id).catch(async (error) => {
      await quota.release();
      throw error;
    });
    // Os exemplos vêm com o conjunto de avaliação deles.
    await seedSampleEvalCases();
    res.status(202).json({ jobIds });
  } catch (error) {
    fail(res, error, 'POST /api/rag/samples');
  }
});

/** Mais do que isso de uma vez não ajuda a ver a fila, só gasta. */
const MAX_REINDEX = 6;

ragRouter.post('/rag/documents/:id/reindex', writeLimit, requireOwner, async (req, res) => {
  if (!requireReady(res)) return;
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  try {
    const { rows } = await pool!.query<{ title: string }>('SELECT title FROM rag.documents WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Documento não encontrado.' });
    const quota = await takeQuota('document', actorOf(req));
    if (!quota.ok) return res.status(429).json({ error: quota.message });
    const params = {
      chunkSize: clamp(req.body?.chunkSize, MIN_CHUNK_CHARS, MAX_CHUNK_CHARS, 650),
      chunkOverlap: clamp(req.body?.chunkOverlap, 0, MAX_OVERLAP_CHARS, 100),
      defaultProfile: isProfile(req.body?.defaultProfile) ? req.body.defaultProfile : ('Público Interno' as const),
    };
    const [jobId] = await enqueueDocuments([{ kind: 'reindex', title: rows[0].title, documentId: req.params.id, params }], quota.id);
    res.status(202).json({ jobId });
  } catch (error) {
    fail(res, error, 'POST /api/rag/documents/:id/reindex');
  }
});

/** Refaz os documentos marcados, com os parâmetros que cada um já tem: é como ver a fila encher sem criar documento novo. */
ragRouter.post('/rag/reindex', writeLimit, requireOwner, async (req, res) => {
  if (!requireReady(res)) return;
  try {
    const { rows } = await pool!.query<{ id: string; title: string; chunk_size: number; chunk_overlap: number; profile: AccessProfile }>(
      `SELECT id, title, chunk_size, chunk_overlap, default_access_profile AS profile
         FROM rag.documents WHERE active ORDER BY size_bytes LIMIT ${MAX_REINDEX}`
    );
    if (rows.length === 0) return res.status(409).json({ error: 'Nenhum documento marcado para consulta.' });
    const quota = await takeQuota('document', actorOf(req));
    if (!quota.ok) return res.status(429).json({ error: quota.message });
    const jobIds = await enqueueDocuments(
      rows.map((d) => ({
        kind: 'reindex' as const,
        title: d.title,
        documentId: d.id,
        params: { chunkSize: d.chunk_size, chunkOverlap: d.chunk_overlap, defaultProfile: d.profile },
      })),
      quota.id
    );
    res.status(202).json({ jobIds });
  } catch (error) {
    fail(res, error, 'POST /api/rag/reindex');
  }
});

const stateRoute = (path: string, load: () => Promise<unknown>) =>
  ragRouter.get(path, async (_req, res) => {
    if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
    try {
      res.json(await load());
    } catch (error) {
      fail(res, error, `GET /api${path}`);
    }
  });
stateRoute('/rag/queue/documents', documentQueueState);
stateRoute('/rag/queue/questions', questionQueueState);
stateRoute('/rag/cache', async () => ({ entries: await cacheEntries() }));

ragRouter.patch('/rag/documents/:id', searchLimit, requireOwner, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'Informe active: true ou false.' });
  try {
    const { rowCount } = await pool.query('UPDATE rag.documents SET active = $2, updated_at = now() WHERE id = $1', [
      req.params.id,
      req.body.active,
    ]);
    if (!rowCount) return res.status(404).json({ error: 'Documento não encontrado.' });
    res.json({ id: req.params.id, active: req.body.active });
  } catch (error) {
    fail(res, error, 'PATCH /api/rag/documents/:id');
  }
});

ragRouter.patch('/rag/documents/:id/access', searchLimit, requireOwner, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  const { section, profile } = req.body ?? {};
  if (typeof section !== 'string' || !isProfile(profile)) return res.status(400).json({ error: 'Informe a seção e o perfil de acesso.' });
  try {
    // As respostas guardadas deixam de valer sozinhas: o perfil de cada chunk faz parte da chave do cache.
    const chunks = await setSectionAccess(req.params.id, section, profile);
    if (chunks === null) return res.status(404).json({ error: 'Seção não encontrada neste documento.' });
    res.json({ chunks });
  } catch (error) {
    fail(res, error, 'PATCH /api/rag/documents/:id/access');
  }
});

ragRouter.delete('/rag/documents/:id', writeLimit, requireOwner, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  try {
    // Os exemplos também podem ser removidos: o botão "Indexar os documentos de exemplo" os traz de volta.
    const { rowCount } = await pool.query('DELETE FROM rag.documents WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Documento não encontrado.' });
    // O nome dele também sai do histórico da fila.
    await pool.query('DELETE FROM rag.jobs WHERE document_id = $1', [req.params.id]);
    // As respostas guardadas que citam o documento saem junto com ele.
    await purgeAnswers();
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
    const masked = maskSensitiveData(query).text;
    const result = await metered({ operation: 'search', source: 'pipeline', question: masked, documentId }, () =>
      hybridSearch({
        // Dados pessoais não vão para a Cohere nem para o registro de consultas.
        query: masked,
        source: 'pipeline',
        accessProfile: isProfile(req.body?.accessProfile) ? req.body.accessProfile : 'Público Interno',
        documentId,
        topN: clamp(req.body?.topN, 1, 8, 4),
      })
    );
    res.json(result);
  } catch (error) {
    fail(res, error, 'POST /api/rag/search');
  }
});

ragRouter.get('/rag/queries', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    res.json({ queries: await listQueries(clamp(req.query.limit, 1, 50, 15)) });
  } catch (error) {
    fail(res, error, 'GET /api/rag/queries');
  }
});

ragRouter.get('/rag/queries/:id', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Consulta não encontrada.' });
  try {
    const result = await loadStoredQuery(req.params.id);
    if (!result) return res.status(404).json({ error: 'Consulta não encontrada.' });
    res.json(result);
  } catch (error) {
    fail(res, error, 'GET /api/rag/queries/:id');
  }
});

ragRouter.get('/rag/costs', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  const asked = typeof req.query.since === 'string' && !Number.isNaN(Date.parse(req.query.since)) ? new Date(req.query.since) : null;
  try {
    // O que veio antes do último "Limpar" não entra em período nenhum.
    const resetAt = await lastCostReset();
    const since = asked && resetAt ? (asked > resetAt ? asked : resetAt) : (asked ?? resetAt);
    const [summary, cache, exchange] = await Promise.all([usageSummary(since), cacheStats(since), usdToBrl()]);
    res.json({
      ...summary,
      resetAt,
      cache,
      exchange,
      prices: PRICE_TABLE,
      modelPrices: MODEL_PRICES,
      pricesCheckedAt: PRICES_CHECKED_AT,
      baselineModel: BASELINE_MODEL,
    });
  } catch (error) {
    fail(res, error, 'GET /api/rag/costs');
  }
});

ragRouter.post('/rag/costs/reset', writeLimit, requireOwner, async (_req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    res.json({ resetAt: await resetCosts() });
  } catch (error) {
    fail(res, error, 'POST /api/rag/costs/reset');
  }
});

const evalLimit = rateLimit({ windowMs: 60 * 60_000, max: 6 });

/** Quanto quem está vendo ainda pode gastar (server/rag/quota.ts). */
ragRouter.get('/rag/quota', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    const actor = actorOf(req);
    res.json({ owner: actor.owner, ...(await quotaStatus(actor)) });
  } catch (error) {
    fail(res, error, 'GET /api/rag/quota');
  }
});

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
    const golden = GOLDEN_VERSIONS.find((v) => v === req.body?.golden) ?? null;
    const measureAnswers = req.body?.measureAnswers === true || golden !== null;
    if (measureAnswers && !claudeClient) {
      return res.status(503).json({ error: 'ANTHROPIC_API_KEY não configurada: não dá para medir as respostas.' });
    }
    const quota = await takeQuota('evals', actorOf(req));
    if (!quota.ok) return res.status(429).json({ error: quota.message });
    const result = await startEvalRun(
      typeof req.body?.label === 'string' ? req.body.label : null,
      measureAnswers,
      golden
    ).catch(async (error) => {
      await quota.release();
      throw error;
    });
    if ('error' in result) {
      await quota.release();
      return res.status(409).json(result);
    }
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

ragRouter.post('/rag/evals/runs/:id/review', searchLimit, requireOwner, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  const { question, correct } = req.body ?? {};
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Rodada não encontrada.' });
  if (typeof question !== 'string' || !(correct === null || typeof correct === 'boolean')) {
    return res.status(400).json({ error: 'Informe a pergunta e se a resposta acertou.' });
  }
  try {
    if (!(await reviewAnswer(req.params.id, question, correct))) return res.status(404).json({ error: 'Essa rodada não tem gabarito para esta pergunta.' });
    res.status(204).end();
  } catch (error) {
    fail(res, error, 'POST /api/rag/evals/runs/:id/review');
  }
});

const ASK_SOURCES = ['chat', 'guardrails', 'entendimento', 'respostas'] as const;
const askSource = (value: unknown): QuerySource =>
  ASK_SOURCES.includes(value as (typeof ASK_SOURCES)[number]) ? (value as QuerySource) : 'chat';

/**
 * O chat: a pergunta passa pelo grafo do LangGraph (server/rag/askGraph.ts):
 * guardrails de entrada → análise (desambiguação e complexidade) → cache semântico
 * (a mesma pergunta já respondida volta pronta; useCache: false ignora) → busca híbrida
 * + rerank → resposta com o modelo escolhido → guardrails de saída, com uma
 * segunda tentativa no modelo maior se o menor for reprovado. Só os trechos que
 * voltam da busca vão para o Claude; a tela não escolhe nem envia os trechos.
 *
 * Com Accept: text/event-stream, transmite os passos e o texto enquanto saem
 * (src/shared/types/askStream.ts); sem ele, responde o JSON inteiro no fim.
 */
ragRouter.post('/rag/ask', searchLimit, (req, res) =>
  metered(
    {
      operation: 'ask',
      source: askSource(req.body?.source),
      question: typeof req.body?.question === 'string' ? req.body.question.slice(0, 500) : '',
    },
    () => askHandler(req, res)
  )
);

async function askHandler(req: Request, res: Response) {
  if (!requireReady(res)) return;
  if (!claudeClient) return res.status(503).json({ error: 'ANTHROPIC_API_KEY não configurada no servidor.' });
  const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 500) : '';
  if (!rawQuestion) return res.status(400).json({ error: 'A pergunta não pode estar vazia.' });
  const accessProfile: AccessProfile = isProfile(req.body?.accessProfile) ? req.body.accessProfile : 'Público Interno';
  const history = (Array.isArray(req.body?.history) ? req.body.history : [])
    .filter((t: unknown): t is { role: 'user' | 'assistant'; text: string } => {
      const turn = t as { role?: unknown; text?: unknown };
      return (turn.role === 'user' || turn.role === 'assistant') && typeof turn.text === 'string';
    })
    .slice(-6)
    .map((t: { role: 'user' | 'assistant'; text: string }) => ({ role: t.role, text: t.text.slice(0, 2000) }));

  // Os erros de cima ainda saem como JSON com o status certo; daqui em diante a transmissão já começou.
  const stream = wantsEventStream(req) ? openEventStream<AskStreamEvent<unknown>>(res) : null;
  try {
    const run = await runAskGraph({
      question: rawQuestion,
      accessProfile,
      history,
      source: askSource(req.body?.source),
      useCache: req.body?.useCache !== false,
      onProgress: stream?.send,
    });
    const guardrails: GuardrailReport = {
      verdict: run.verdict,
      checks: run.checks,
      claims: run.claims,
      draftAnswer: run.draft,
      faithfulness: run.faithfulness,
    };
    const result = {
      answer: run.answer,
      model: run.answerModel,
      sources: run.sources,
      blockedByAccess: run.blockedByAccess,
      queryId: run.queryId,
      noDocuments: run.verdict === 'no-documents',
      guardrails,
      route: {
        runId: run.runId,
        question: run.question,
        analysis: run.analysis,
        answerModel: run.answerModel,
        attempts: run.attempts,
        cache: run.cache,
        path: run.path,
        steps: run.steps,
      },
      timingsMs: {
        embedding: run.timings.embedding ?? 0,
        hybridSql: run.timings.hybridSql ?? 0,
        rerank: run.timings.rerank ?? 0,
        answer: run.timings.answer ?? 0,
        verification: run.timings.verification ?? 0,
        total: run.totalMs,
      },
    };
    if (!stream) return res.json(result);
    stream.send({ type: 'done', result });
    stream.close();
  } catch (error) {
    if (stream) {
      // A mensagem de um erro inesperado pode ter detalhes do servidor: fica no log.
      if (!(error instanceof AnswerError)) console.error('POST /api/rag/ask:', error);
      stream.send({ type: 'error', error: error instanceof AnswerError ? error.message : 'Não foi possível responder agora. Tente de novo em instantes.' });
      return stream.close();
    }
    if (error instanceof AnswerError) return res.status(error.status).json({ error: error.message });
    fail(res, error, 'POST /api/rag/ask');
  }
}

/** O grafo como o LangGraph o descreve (Mermaid) e os modelos de cada caminho. */
ragRouter.get('/rag/graph', async (_req, res) => {
  try {
    res.json({ mermaid: await askGraphMermaid(), smallModel: SMALL_MODEL, largeModel: LARGE_MODEL });
  } catch (error) {
    fail(res, error, 'GET /api/rag/graph');
  }
});

/** Últimas execuções do grafo, com o caminho e cada passo. */
ragRouter.get('/rag/ask-runs', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    const { question, profile } = req.query;
    const of = typeof question === 'string' && isProfile(profile) ? { question, profile } : undefined;
    res.json({ runs: await listAskRuns(clamp(req.query.limit, 1, 50, 15), req.query.review === '1', of) });
  } catch (error) {
    fail(res, error, 'GET /api/rag/ask-runs');
  }
});

const feedbackLimit = rateLimit({ windowMs: 60 * 60_000, max: 60 });

/** 👍, 👎 ou nenhum (null desfaz o voto). */
ragRouter.post('/rag/ask-runs/:id/feedback', feedbackLimit, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  const value = req.body?.value;
  if (value !== 1 && value !== -1 && value !== null) return res.status(400).json({ error: 'O voto deve ser 1, -1 ou null.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Pergunta não encontrada.' });
  try {
    if (!(await saveFeedback(req.params.id, value))) return res.status(404).json({ error: 'Pergunta não encontrada.' });
    res.status(204).end();
  } catch (error) {
    fail(res, error, 'POST /api/rag/ask-runs/:id/feedback');
  }
});

/** Indicadores das perguntas no período: latência por etapa, custo, qualidade e falhas. */
ragRouter.get('/rag/metrics', async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  try {
    res.json(await askMetrics(clamp(req.query.days, 1, 90, 30)));
  } catch (error) {
    fail(res, error, 'GET /api/rag/metrics');
  }
});
