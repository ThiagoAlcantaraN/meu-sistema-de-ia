/**
 * Evals de recuperação da pipeline de RAG.
 *
 * Cada caso do conjunto de avaliação tem uma pergunta, um perfil de acesso e
 * um trecho de evidência. A rodada faz a busca de verdade (embedding da
 * pergunta, SQL híbrido e rerank) e mede, em cada etapa, em que posição veio
 * o primeiro chunk que contém a evidência:
 *
 * - Hit@k: fração de perguntas com a evidência entre os k primeiros;
 * - MRR: média de 1/posição (1 = sempre em primeiro; 0 = nunca achou);
 * - Vazamentos: casos "restricted" em que a evidência chegou a um perfil que
 *   não pode vê-la (o esperado é zero).
 *
 * Com o gabarito (goldenAnswers.ts), a rodada também mede se a resposta está
 * certa: um juiz compara com a resposta escrita por uma pessoa, e o dono do site
 * confere o juiz marcando acertou ou errou.
 *
 * Cada rodada guarda a configuração da pipeline e o commit do código, para
 * comparar uma "release" com a anterior.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { metered } from './usage';
import { RBAC_PERMISSIONS } from '../../src/shared/rbac/accessControl';
import { SAMPLE_EVAL_CASES } from '../../src/modules/rag/data/sampleEvalCases';
import { GOLDEN_CASES, GOLDEN_PROFILE, type GoldenVersion } from '../../src/modules/rag/data/goldenAnswers';
import type { AccessProfile } from '../../src/shared/types/domain';
import { AnswerError, generateGroundedAnswer } from '../ai/answer';
import { embedTexts } from '../ai/cohere';
import { buildSystemInstruction } from '../../src/shared/guardrails/definitions';
import { config } from '../config';
import { pool } from '../db/pool';
import { MIN_RERANK_SCORE, VERIFIER_MODEL, checkCitations, verifyFaithfulness } from './guardrails';
import { JUDGE_MODEL, judgeAnswer, type Judgement } from './judge';
import { CANDIDATES_PER_SEARCH, RERANK_CANDIDATES, RRF_K, rerankHits, runHybridQuery, since, type SearchHit } from './search';
import { normalizeText, queryTerms, toOrTsQuery } from '../../src/shared/search/textSearch';

export const EVAL_STAGES = ['lexical', 'semantic', 'hybrid', 'reranked'] as const;
export type EvalStage = (typeof EVAL_STAGES)[number];

export interface StageMetrics {
  hitAt1: number;
  hitAt3: number;
  hitAt5: number;
  mrr: number;
}

export interface RunMetrics {
  stages: Record<EvalStage, StageMetrics>;
  access: { restrictedCases: number; leaks: number };
  relevantCases: number;
  skippedCases: number;
  avgLatencyMs: { embedding: number; hybridSql: number; rerank: number };
  /** Só nas rodadas que medem a fidelidade das respostas. */
  answers?: AnswerMetrics;
}

/** Resultado da resposta gerada para um caso. */
export interface CaseAnswer {
  verdict: 'passed' | 'blocked-output' | 'no-context' | 'error';
  claims: number;
  supported: number;
  faithfulness: number | null;
  citationsOk: boolean;
  answerMs: number;
  verificationMs: number;
  error?: string;
  /** Só nas rodadas com gabarito. */
  graded?: GradedAnswer;
}

/** A resposta do agente ao lado do gabarito, com a nota do juiz e a da pessoa. */
export interface GradedAnswer {
  /** O que o agente escreveu (vazio quando nenhum trecho passou da nota mínima). */
  text: string;
  golden: string;
  judge: Judgement;
  /** O voto do dono do site: null enquanto ele não olhou. */
  human: boolean | null;
  /** O documento não trata do assunto: não há trecho certo para a busca achar. */
  outOfScope: boolean;
}

export interface AnswerMetrics {
  /** Casos com resposta verificada. */
  evaluated: number;
  /** Média de afirmações apoiadas / total. */
  faithfulness: number;
  /** Respostas com pelo menos uma afirmação sem apoio. */
  hallucinated: number;
  /** Respostas que os guardrails de saída bloqueariam. */
  blocked: number;
  /** Casos em que nenhum trecho passou da nota mínima. */
  noContext: number;
  errors: number;
  avgAnswerMs: number;
  /** Só nas rodadas com gabarito: respostas que o juiz considerou certas. */
  correct?: number;
  graded?: number;
}

interface EvalCaseRow {
  /** null nos casos do gabarito, que ficam no código. */
  id: string | null;
  question: string;
  access_profile: AccessProfile;
  expected_evidence: string;
  kind: 'relevant' | 'restricted';
  golden?: { answer: string; evidence: string[] };
}

/** Quantas perguntas do gabarito rodam ao mesmo tempo. */
const GOLDEN_PARALLEL = 3;

/** Uma rodada parada há mais que isso é considerada perdida (ex.: o servidor reiniciou). */
const STALE_RUN_MINUTES = 15;

/** Commit do código em execução: gravado no pacote pelo CI (build-info.json). */
function buildCommit(): string {
  try {
    const info = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'build-info.json'), 'utf8'));
    if (typeof info.commit === 'string') return info.commit.slice(0, 7);
  } catch {
    /* fora do pacote de produção */
  }
  return process.env.GIT_COMMIT?.slice(0, 7) || 'local';
}

export async function seedSampleEvalCases() {
  if (!pool) return;
  for (const c of SAMPLE_EVAL_CASES) {
    await pool.query(
      `INSERT INTO rag.eval_cases (question, access_profile, expected_evidence, kind, is_sample)
       VALUES ($1, $2, $3, $4, true) ON CONFLICT (question) DO NOTHING`,
      [c.question, c.accessProfile, c.expectedEvidence, c.kind]
    );
  }
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round = (value: number) => Math.round(value * 1000) / 1000;

export function stageMetrics(ranks: (number | null)[]): StageMetrics {
  return {
    hitAt1: round(mean(ranks.map((r) => (r !== null && r <= 1 ? 1 : 0)))),
    hitAt3: round(mean(ranks.map((r) => (r !== null && r <= 3 ? 1 : 0)))),
    hitAt5: round(mean(ranks.map((r) => (r !== null && r <= 5 ? 1 : 0)))),
    mrr: round(mean(ranks.map((r) => (r !== null ? 1 / r : 0)))),
  };
}

/** Posição (1-based) do primeiro item cujo texto contém a evidência (todas as partes dela, se houver mais de uma). */
export function firstMatch<T>(items: T[], text: (item: T) => string, evidence: string | string[]): number | null {
  const parts = [evidence].flat();
  const index = items.findIndex((item) => {
    const content = normalizeText(text(item));
    return parts.every((part) => content.includes(part));
  });
  return index === -1 ? null : index + 1;
}


async function snapshotConfig(measureAnswers: boolean, golden: GoldenVersion | null) {
  const { rows } = await pool!.query(
    `SELECT d.file_name, d.chunk_size, d.chunk_overlap, d.embedding_model, count(c.id)::int AS chunks
       FROM rag.documents d LEFT JOIN rag.chunks c ON c.document_id = d.id
      WHERE d.active
      GROUP BY d.id ORDER BY d.file_name`
  );
  const cases = await pool!.query<{ n: string }>('SELECT count(*) AS n FROM rag.eval_cases');
  return {
    embeddingModel: config.cohereEmbedModel,
    embeddingDimensions: config.embeddingDimensions,
    rerankModel: config.cohereRerankModel,
    rrfK: RRF_K,
    candidatesPerSearch: CANDIDATES_PER_SEARCH,
    rerankCandidates: RERANK_CANDIDATES,
    documents: rows,
    evalCases: golden ? GOLDEN_CASES.length : Number(cases.rows[0].n),
    golden,
    judgeModel: golden ? JUDGE_MODEL : null,
    measureAnswers,
    answerModel: measureAnswers ? config.claudeModel : null,
    verifierModel: measureAnswers ? VERIFIER_MODEL : null,
    // Impressão digital do prompt de resposta: mostra quando ele mudou entre duas rodadas.
    answerPrompt: crypto.createHash('sha256').update(buildSystemInstruction('{perfil}')).digest('hex').slice(0, 8),
  };
}

async function executeRun(runId: string, cases: EvalCaseRow[], measureAnswers: boolean) {
  const db = pool!;
  const ranksByStage: Record<EvalStage, (number | null)[]> = { lexical: [], semantic: [], hybrid: [], reranked: [] };
  const latencies = { embedding: [] as number[], hybridSql: [] as number[], rerank: [] as number[] };
  let restrictedCases = 0;
  let leaks = 0;
  let skipped = 0;

  // Texto normalizado de cada documento marcado para consulta. Um caso só é medido se a
  // evidência existe em algum documento; se existe no documento mas nenhum chunk
  // a contém inteira (o corte a partiu ao meio), conta como erro da pipeline.
  const docs = await db.query<{ parsed_markdown: string }>('SELECT parsed_markdown FROM rag.documents WHERE active');
  const documentTexts = docs.rows.map((d) => normalizeText(d.parsed_markdown));
  const titles = await db.query<{ id: string; title: string }>('SELECT id, title FROM rag.documents');
  const titleById = new Map(titles.rows.map((d) => [d.id, d.title]));
  const answers: CaseAnswer[] = [];

  // Uma chamada de embedding para todas as perguntas da rodada.
  const t = performance.now();
  const vectors = await metered({ operation: 'eval', source: 'evals', baseline: false }, () =>
    embedTexts(
      cases.map((c) => c.question),
      'search_query'
    )
  );
  const embeddingPerCase = since(t) / Math.max(1, cases.length);

  let progress = 0;
  const measureCase = async (evalCase: EvalCaseRow, i: number) => {
    const evidence = evalCase.golden ? evalCase.golden.evidence.map(normalizeText) : normalizeText(evalCase.expected_evidence);
    const allowedProfiles = RBAC_PERMISSIONS[evalCase.access_profile] ?? ['Público Interno'];
    const ranks: Record<EvalStage, number | null> = { lexical: null, semantic: null, hybrid: null, reranked: null };
    let leaked = false;
    let rerankMs = 0;
    let answer: CaseAnswer | null = null;

    let t = performance.now();
    const hits: SearchHit[] = await runHybridQuery({
      queryVector: vectors[i],
      tsquery: toOrTsQuery(queryTerms(evalCase.question)),
      allowedProfiles,
      documentId: null,
    });
    const sqlMs = since(t);

    if (typeof evidence === 'string' && !documentTexts.some((text) => text.includes(evidence))) {
      // O documento com a evidência não está no banco: o caso não mede nada.
      skipped += 1;
    } else if (evalCase.kind === 'restricted') {
      restrictedCases += 1;
      leaked = firstMatch(hits, (h) => h.content, evidence) !== null;
      if (leaked) leaks += 1;
    } else {
      // Cada caso medido vira uma operação de custo (rerank e, se medir, resposta e verificação).
      await metered({ operation: 'eval', source: 'evals', question: evalCase.question }, async () => {
        const byRank = (key: 'lexical' | 'semantic') =>
          hits.filter((h) => h[key]).sort((a, b) => a[key]!.rank - b[key]!.rank);
        ranks.lexical = firstMatch(byRank('lexical'), (h) => h.content, evidence);
        ranks.semantic = firstMatch(byRank('semantic'), (h) => h.content, evidence);
        ranks.hybrid = firstMatch(hits, (h) => h.content, evidence);

        t = performance.now();
        const reranked = await rerankHits(evalCase.question, hits, RERANK_CANDIDATES);
        rerankMs = since(t);
        const contentById = new Map(hits.map((h) => [h.chunkId, h.content]));
        ranks.reranked = firstMatch(reranked, (r) => contentById.get(r.chunkId) ?? '', evidence);

        if (measureAnswers) {
          // O mesmo caminho do chat: trechos acima da nota mínima → Claude → guardrails de saída.
          const hitById = new Map(hits.map((h) => [h.chunkId, h]));
          const context = reranked
            .filter((r) => r.score >= MIN_RERANK_SCORE)
            .slice(0, 4)
            .map((r) => ({ ...hitById.get(r.chunkId)!, score: r.score }));
          answer = await measureAnswer(evalCase, context, titleById);
          answers.push(answer);
        }
      });
      // Sem evidência no gabarito, o documento não trata do assunto: só a resposta conta.
      if (evidence.length > 0) for (const stage of EVAL_STAGES) ranksByStage[stage].push(ranks[stage]);
      else for (const stage of EVAL_STAGES) ranks[stage] = null;
      latencies.rerank.push(rerankMs);
    }
    latencies.embedding.push(embeddingPerCase);
    latencies.hybridSql.push(sqlMs);

    await db.query(
      `INSERT INTO rag.eval_results (run_id, case_id, question, kind, access_profile, ranks, leaked, latency_ms, answer)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        runId,
        evalCase.id,
        evalCase.question,
        evalCase.kind,
        evalCase.access_profile,
        JSON.stringify(ranks),
        leaked,
        JSON.stringify({ embedding: Math.round(embeddingPerCase), hybridSql: sqlMs, rerank: rerankMs }),
        answer ? JSON.stringify(answer) : null,
      ]
    );
    progress += 1;
    await db.query('UPDATE rag.eval_runs SET progress = greatest(progress, $2) WHERE id = $1', [runId, progress]);
  };
  const parallel = cases[0]?.golden ? GOLDEN_PARALLEL : 1;
  for (let i = 0; i < cases.length; i += parallel) {
    await Promise.all(cases.slice(i, i + parallel).map((c, j) => measureCase(c, i + j)));
  }

  const metrics: RunMetrics = {
    stages: {
      lexical: stageMetrics(ranksByStage.lexical),
      semantic: stageMetrics(ranksByStage.semantic),
      hybrid: stageMetrics(ranksByStage.hybrid),
      reranked: stageMetrics(ranksByStage.reranked),
    },
    access: { restrictedCases, leaks },
    relevantCases: ranksByStage.hybrid.length,
    skippedCases: skipped,
    avgLatencyMs: {
      embedding: Math.round(mean(latencies.embedding)),
      hybridSql: Math.round(mean(latencies.hybridSql)),
      rerank: Math.round(mean(latencies.rerank)),
    },
    ...(measureAnswers ? { answers: answerMetrics(answers) } : {}),
  };
  await db.query(`UPDATE rag.eval_runs SET status = 'done', metrics = $2, finished_at = now() WHERE id = $1`, [
    runId,
    JSON.stringify(metrics),
  ]);
}

/** Gera a resposta de um caso e passa pelos guardrails de saída. */
async function measureAnswer(
  evalCase: EvalCaseRow,
  context: (SearchHit & { score: number })[],
  titleById: Map<string, string>
): Promise<CaseAnswer> {
  const empty = { claims: 0, supported: 0, faithfulness: null, citationsOk: false, answerMs: 0, verificationMs: 0 };
  const { golden } = evalCase;
  const grade = async (text: string): Promise<Pick<CaseAnswer, 'graded'>> => {
    if (!golden) return {};
    const answer = text || 'Não encontrei essa informação nos documentos.';
    const judge = await judgeAnswer({ question: evalCase.question, golden: golden.answer, answer });
    return { graded: { text, golden: golden.answer, judge, human: null, outOfScope: golden.evidence.length === 0 } };
  };
  if (context.length === 0) return { verdict: 'no-context', ...empty, ...(await grade('')) };
  try {
    let t = performance.now();
    const { answer } = await generateGroundedAnswer({
      question: evalCase.question,
      documentTitle: 'documentos marcados para consulta',
      userProfile: evalCase.access_profile,
      history: [],
      chunks: context.map((h) => ({
        id: h.chunkId,
        index: h.chunkIndex,
        heading: h.sectionHeading,
        content: h.content,
        accessProfile: h.accessProfile,
        score: h.score,
        documentTitle: titleById.get(h.documentId),
      })),
    });
    const answerMs = since(t);
    const citations = checkCitations(answer, context.length);
    t = performance.now();
    const [verification, graded] = await Promise.all([
      verifyFaithfulness({
        question: evalCase.question,
        answer,
        sources: context.map((h) => ({ content: h.content, sectionHeading: h.sectionHeading, documentTitle: titleById.get(h.documentId) ?? '' })),
      }),
      grade(answer),
    ]);
    const verificationMs = since(t);
    if (verification.check.status === 'skipped') {
      return { verdict: 'error', ...empty, answerMs, verificationMs, error: verification.check.detail, ...graded };
    }
    const supported = verification.claims.filter((c) => c.supported).length;
    const blocked = citations.status === 'failed' || verification.check.status === 'failed';
    return {
      verdict: blocked ? 'blocked-output' : 'passed',
      claims: verification.claims.length,
      supported,
      faithfulness: verification.faithfulness,
      citationsOk: citations.status === 'passed',
      answerMs,
      verificationMs,
      ...graded,
    };
  } catch (error) {
    return { verdict: 'error', ...empty, error: error instanceof AnswerError || error instanceof Error ? error.message : 'erro' };
  }
}

export function answerMetrics(answers: CaseAnswer[]): AnswerMetrics {
  const verified = answers.filter((a) => a.faithfulness !== null);
  const graded = answers.filter((a) => a.graded && a.graded.judge.correct !== null);
  return {
    evaluated: verified.length,
    faithfulness: verified.length ? mean(verified.map((a) => a.faithfulness!)) : 0,
    hallucinated: verified.filter((a) => a.supported < a.claims).length,
    blocked: answers.filter((a) => a.verdict === 'blocked-output').length,
    noContext: answers.filter((a) => a.verdict === 'no-context').length,
    errors: answers.filter((a) => a.verdict === 'error').length,
    avgAnswerMs: Math.round(mean(verified.map((a) => a.answerMs))),
    ...(graded.length ? { correct: graded.filter((a) => a.graded!.judge.correct).length, graded: graded.length } : {}),
  };
}

/** Marca como falhas as rodadas que ficaram presas (servidor reiniciou no meio). */
async function failStaleRuns() {
  await pool!.query(
    `UPDATE rag.eval_runs SET status = 'failed', error = 'Rodada interrompida (o servidor reiniciou).', finished_at = now()
      WHERE status = 'running' AND started_at < now() - make_interval(mins => $1)`,
    [STALE_RUN_MINUTES]
  );
}

const goldenRows = (version: GoldenVersion): EvalCaseRow[] =>
  GOLDEN_CASES.map((c) => ({
    id: null,
    question: c.question,
    access_profile: GOLDEN_PROFILE,
    expected_evidence: '',
    kind: 'relevant',
    golden: c.golden[version],
  }));

/** O voto de quem conferiu a resposta. Devolve false se a rodada não tem essa pergunta com gabarito. */
export async function reviewAnswer(runId: string, question: string, correct: boolean | null): Promise<boolean> {
  const { rowCount } = await pool!.query(
    `UPDATE rag.eval_results SET answer = jsonb_set(answer, '{graded,human}', $3::jsonb)
      WHERE run_id = $1 AND question = $2 AND answer ? 'graded'`,
    [runId, question, JSON.stringify(correct)]
  );
  return Boolean(rowCount);
}

/** Inicia uma rodada em segundo plano e devolve o id. A tela acompanha pelo progresso. */
export async function startEvalRun(
  label: string | null,
  measureAnswers = false,
  golden: GoldenVersion | null = null
): Promise<{ id: string } | { error: string }> {
  const db = pool!;
  await failStaleRuns();
  const running = await db.query("SELECT 1 FROM rag.eval_runs WHERE status = 'running'");
  if (running.rows.length) return { error: 'Já existe uma rodada em andamento.' };

  const cases = golden ? goldenRows(golden) : (await db.query<EvalCaseRow>(
    'SELECT id, question, access_profile, expected_evidence, kind FROM rag.eval_cases ORDER BY kind, created_at'
  )).rows;
  if (cases.length === 0) return { error: 'Não há casos de avaliação. Indexe os exemplos ou cadastre um caso.' };

  const count = await db.query<{ n: string }>('SELECT count(*) AS n FROM rag.eval_runs');
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO rag.eval_runs (label, status, total, build_commit, config)
     VALUES ($1, 'running', $2, $3, $4) RETURNING id`,
    [
      label?.trim().slice(0, 80) || `Rodada #${Number(count.rows[0].n) + 1}`,
      cases.length,
      buildCommit(),
      JSON.stringify(await snapshotConfig(measureAnswers, golden)),
    ]
  );
  const runId = rows[0].id;

  executeRun(runId, cases, measureAnswers).catch(async (error: Error) => {
    console.error('Erro na rodada de evals:', error.message);
    await db
      .query(`UPDATE rag.eval_runs SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`, [runId, error.message])
      .catch(() => undefined);
  });
  return { id: runId };
}

export async function listEvalRuns(limit = 20) {
  await failStaleRuns();
  const { rows } = await pool!.query(
    `SELECT id, label, status, progress, total, error, build_commit, config, metrics, started_at, finished_at
       FROM rag.eval_runs ORDER BY started_at DESC LIMIT $1`,
    [limit]
  );
  return rows;
}

export async function getEvalRun(id: string) {
  const run = await pool!.query(
    `SELECT id, label, status, progress, total, error, build_commit, config, metrics, started_at, finished_at
       FROM rag.eval_runs WHERE id = $1`,
    [id]
  );
  if (!run.rows[0]) return null;
  const results = await pool!.query(
    `SELECT case_id, question, kind, access_profile, ranks, leaked, latency_ms, answer
       FROM rag.eval_results WHERE run_id = $1 ORDER BY id`,
    [id]
  );
  return { ...run.rows[0], results: results.rows };
}
