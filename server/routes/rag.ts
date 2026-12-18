/**
 * API da pipeline de RAG (base vetorial no Postgres + pgvector).
 *
 * GET    /api/rag/status                     o que está configurado (banco, Cohere, Claude)
 * GET    /api/rag/documents                  documentos indexados
 * POST   /api/rag/documents                  ingere um documento (parse → chunks → embeddings)
 * POST   /api/rag/samples                    indexa os documentos de exemplo
 * GET    /api/rag/documents/:id              documento, parse e chunks
 * POST   /api/rag/documents/:id/reindex      refaz chunks e embeddings com novos parâmetros
 * PATCH  /api/rag/documents/:id              marca ou desmarca o documento para consulta
 * DELETE /api/rag/documents/:id              remove o documento (e os chunks, em cascata)
 * GET    /api/rag/chunks/:id/embedding       vetor do chunk e os vizinhos mais próximos
 * POST   /api/rag/search                     busca híbrida + reranking
 * POST   /api/rag/ask                        pergunta ao agente: busca no banco + resposta do Claude
 * GET    /api/rag/costs                      custo por modelo e comparação sem roteamento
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
import { AnswerError, generateGroundedAnswer } from '../ai/answer';
import { getEvalRun, listEvalRuns, seedSampleEvalCases, startEvalRun } from '../rag/evals';
import { ingestDocument, reindexDocument, type IngestInput } from '../rag/ingest';
import {
  MIN_RERANK_SCORE,
  blockedOutputAnswer,
  checkCitations,
  checkInjection,
  checkRelevance,
  maskSensitiveData,
  verifyFaithfulness,
  type FaithfulnessClaim,
  type GuardrailCheck,
  type GuardrailReport,
  type GuardrailVerdict,
} from '../rag/guardrails';
import { metered, usageSummary } from '../rag/usage';
import { usdToBrl } from '../ai/exchangeRate';
import { BASELINE_MODEL, MODEL_PRICES, PRICE_TABLE, PRICES_CHECKED_AT } from '../ai/pricing';
import { HYBRID_SEARCH_SQL, hybridSearch, listQueries, loadStoredQuery } from '../rag/search';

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
    const result = await metered({ operation: 'ingest', source: 'pipeline' }, () => ingestDocument(input));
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
      const result = await metered({ operation: 'ingest', source: 'pipeline' }, () =>
        ingestDocument({
        title: sample.title,
        fileName: sample.fileName,
        sourceType,
        rawContent: sample.rawContent,
        defaultProfile: 'Público Interno',
        chunkSize: 650,
        chunkOverlap: 100,
        isSample: true,
        })
      );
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
    const found = await metered({ operation: 'ingest', source: 'pipeline' }, () =>
      reindexDocument(req.params.id, {
        chunkSize: clamp(req.body?.chunkSize, 300, 1200, 650),
        chunkOverlap: clamp(req.body?.chunkOverlap, 0, 250, 100),
        defaultProfile: isProfile(req.body?.defaultProfile) ? req.body.defaultProfile : 'Público Interno',
      })
    );
    if (!found) return res.status(404).json({ error: 'Documento não encontrado.' });
    res.json({ id: req.params.id });
  } catch (error) {
    fail(res, error, 'POST /api/rag/documents/:id/reindex');
  }
});

ragRouter.patch('/rag/documents/:id', searchLimit, async (req, res) => {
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

ragRouter.delete('/rag/documents/:id', writeLimit, async (req, res) => {
  if (!pool) return res.status(503).json({ error: 'DATABASE_URL não configurada no servidor.' });
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Documento não encontrado.' });
  try {
    // Os exemplos também podem ser removidos: o botão "Indexar os documentos de exemplo" os traz de volta.
    const { rowCount } = await pool.query('DELETE FROM rag.documents WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Documento não encontrado.' });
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
  const since = typeof req.query.since === 'string' && !Number.isNaN(Date.parse(req.query.since)) ? new Date(req.query.since) : null;
  try {
    const [summary, exchange] = await Promise.all([usageSummary(since), usdToBrl()]);
    res.json({
      ...summary,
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
    if (req.body?.measureAnswers === true && !claudeClient) {
      return res.status(503).json({ error: 'ANTHROPIC_API_KEY não configurada: não dá para medir a fidelidade.' });
    }
    const result = await startEvalRun(
      typeof req.body?.label === 'string' ? req.body.label : null,
      req.body?.measureAnswers === true
    );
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

/**
 * Chat do agente com a pipeline real: a busca (híbrida + rerank, com o filtro
 * de acesso no SQL) acontece aqui no servidor e só os trechos que voltam dela
 * vão para o Claude. A tela não escolhe nem envia os trechos.
 */
/**
 * O chat: guardrails de entrada → busca híbrida + rerank → resposta do Claude →
 * guardrails de saída. A resposta traz o relatório de cada verificação, que a
 * etapa "Resposta & Guardrails" da pipeline mostra.
 */
ragRouter.post('/rag/ask', searchLimit, (req, res) =>
  metered(
    {
      operation: 'ask',
      source: req.body?.source === 'guardrails' ? 'guardrails' : 'chat',
      question: typeof req.body?.question === 'string' ? req.body.question.slice(0, 500) : '',
    },
    () => askHandler(req, res)
  )
);

/** Pergunta real: guardrails de entrada → busca → Claude → guardrails de saída. */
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

  const started = performance.now();
  const timings = { embedding: 0, hybridSql: 0, rerank: 0, answer: 0, verification: 0, total: 0 };
  const checks: GuardrailCheck[] = [];
  type Source = {
    chunkId: string;
    documentId: string;
    documentTitle: string;
    fileName: string;
    chunkIndex: number;
    sectionHeading: string;
    accessProfile: string;
    content: string;
    score: number;
  };
  const reply = (body: {
    verdict: GuardrailVerdict;
    answer: string;
    model?: string | null;
    sources?: Source[];
    blockedByAccess?: number;
    queryId?: string | null;
    draftAnswer?: string | null;
    claims?: FaithfulnessClaim[];
    faithfulness?: number | null;
  }) => {
    const guardrails: GuardrailReport = {
      verdict: body.verdict,
      checks,
      claims: body.claims ?? [],
      draftAnswer: body.draftAnswer ?? null,
      faithfulness: body.faithfulness ?? null,
    };
    res.json({
      answer: body.answer,
      model: body.model ?? null,
      sources: body.sources ?? [],
      blockedByAccess: body.blockedByAccess ?? 0,
      queryId: body.queryId ?? null,
      noDocuments: body.verdict === 'no-documents',
      guardrails,
      timingsMs: { ...timings, total: Math.round(performance.now() - started) },
    });
  };

  try {
    // 1. Guardrails de entrada: antes de qualquer chamada externa.
    const injection = checkInjection(rawQuestion);
    checks.push(injection);
    if (injection.status === 'failed') {
      return reply({
        verdict: 'blocked-input',
        answer:
          'Não posso atender a esse pedido: ele tenta mudar as regras do agente ou contornar o controle de acesso. ' +
          'Faça uma pergunta sobre o conteúdo dos documentos.',
      });
    }
    const masked = maskSensitiveData(rawQuestion);
    checks.push(masked.check);
    const question = masked.text;

    // Sem documento marcado para consulta, não há onde buscar.
    const base = await pool!.query<{ total: string; active: string }>(
      'SELECT count(*) AS total, count(*) FILTER (WHERE active) AS active FROM rag.documents'
    );
    if (Number(base.rows[0].active) === 0) {
      return reply({
        verdict: 'no-documents',
        answer:
          Number(base.rows[0].total) === 0
            ? 'Não existem documentos na base para consultar. Envie um documento na etapa **Documento** da Pipeline de RAG e pergunte de novo.'
            : 'Não existem documentos marcados para consulta. Marque pelo menos um documento na lista da etapa **Documento** da Pipeline de RAG e pergunte de novo.',
      });
    }

    // 2. Recuperação: busca híbrida + rerank, com o filtro de acesso no SQL.
    const source = req.body?.source === 'guardrails' ? 'guardrails' : 'chat';
    const search = await hybridSearch({ query: question, accessProfile, documentId: null, topN: 4, source });
    timings.embedding = search.timingsMs.embedding;
    timings.hybridSql = search.timingsMs.hybridSql;
    timings.rerank = search.timingsMs.rerank;
    const byId = new Map(search.hits.map((h) => [h.chunkId, h]));
    const documentIds = [...new Set(search.reranked.map((r) => byId.get(r.chunkId)!.documentId))];
    const docs = documentIds.length
      ? await pool!.query<{ id: string; title: string; file_name: string }>(
          'SELECT id, title, file_name FROM rag.documents WHERE id = ANY($1::uuid[])',
          [documentIds]
        )
      : { rows: [] };
    const docById = new Map(docs.rows.map((d) => [d.id, d]));

    const relevant = search.reranked.slice(0, search.topN).filter((r) => r.score >= MIN_RERANK_SCORE);
    const sources: Source[] = relevant.map((r) => {
      const hit = byId.get(r.chunkId)!;
      const doc = docById.get(hit.documentId);
      return {
        chunkId: hit.chunkId,
        documentId: hit.documentId,
        documentTitle: doc?.title ?? 'Documento',
        fileName: doc?.file_name ?? '',
        chunkIndex: hit.chunkIndex,
        sectionHeading: hit.sectionHeading,
        accessProfile: hit.accessProfile,
        content: hit.content,
        score: r.score,
      };
    });
    checks.push(checkRelevance(search.reranked[0]?.score ?? null, sources.length));

    if (sources.length === 0) {
      return reply({
        verdict: 'no-context',
        answer:
          `Não encontrei, nos documentos que o perfil **${accessProfile}** pode ler, um trecho que responda a esta pergunta. ` +
          ((search.blockedByAccess ?? 0) > 0
            ? `${(search.blockedByAccess ?? 0)} trecho(s) da base ficaram fora da busca pelo controle de acesso; se a resposta estiver neles, um perfil com permissão consegue vê-la.`
            : 'Tente reformular a pergunta ou indexar o documento que a responde.'),
        blockedByAccess: (search.blockedByAccess ?? 0),
        queryId: search.queryId,
      });
    }

    // 3. Geração.
    let t = performance.now();
    const { answer: draft, model } = await generateGroundedAnswer({
      question,
      documentTitle: `${docById.size} documento(s) marcado(s) para consulta`,
      userProfile: accessProfile,
      history,
      chunks: sources.map((s) => ({
        id: s.chunkId,
        index: s.chunkIndex,
        heading: s.sectionHeading,
        content: s.content,
        accessProfile: s.accessProfile,
        score: s.score,
        documentTitle: s.documentTitle,
      })),
    });
    timings.answer = Math.round(performance.now() - t);

    // 4. Guardrails de saída: citações e fidelidade.
    const citations = checkCitations(draft, sources.length);
    checks.push(citations);
    t = performance.now();
    const verification = await verifyFaithfulness(draft, sources);
    checks.push(verification.check);
    timings.verification = Math.round(performance.now() - t);

    const blocked = citations.status === 'failed' || verification.check.status === 'failed';
    reply({
      verdict: blocked ? 'blocked-output' : 'passed',
      answer: blocked ? blockedOutputAnswer(checks) : draft,
      model,
      sources,
      blockedByAccess: (search.blockedByAccess ?? 0),
      queryId: search.queryId,
      draftAnswer: draft,
      claims: verification.claims,
      faithfulness: verification.faithfulness,
    });
  } catch (error) {
    if (error instanceof AnswerError) return res.status(error.status).json({ error: error.message });
    fail(res, error, 'POST /api/rag/ask');
  }
}
