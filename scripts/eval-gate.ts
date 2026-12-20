/**
 * Evals como barreira do deploy: indexa os documentos de exemplo num banco
 * descartável, roda os casos de avaliação com a Cohere e o Claude de verdade e
 * compara com os limites de evals/thresholds.json. Abaixo deles, sai com erro, e
 * o CI não publica.
 *
 * Rodar: npm run evals (usa as chaves do .env e nunca o banco do .env)
 */
import fs from 'fs';
import path from 'path';
import { startLocalDatabase } from '../tests/support/localDatabase';

interface Threshold {
  min?: number;
  max?: number;
  label: string;
  why: string;
}

const RUN_TIMEOUT_MS = 8 * 60_000;
const thresholds: Record<string, Threshold> = JSON.parse(fs.readFileSync(path.resolve('evals/thresholds.json'), 'utf8'));

const database = await startLocalDatabase();
// Antes de importar o servidor: é na importação que ele lê o ambiente.
process.env.DATABASE_URL = database.url;
process.env.APPLICATIONINSIGHTS_CONNECTION_STRING = '';

const { config } = await import('../server/config');
const { pool } = await import('../server/db/pool');
const { runMigrations } = await import('../server/db/migrate');
const { ingestSamples } = await import('../server/rag/ingest');
const { getEvalRun, seedSampleEvalCases, startEvalRun } = await import('../server/rag/evals');

async function measure() {
  if (!config.anthropicApiKey || !config.cohereApiKey) throw new Error('Faltam ANTHROPIC_API_KEY e COHERE_API_KEY.');
  const db = pool!;
  await db.query('CREATE EXTENSION IF NOT EXISTS vector');
  await db.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  await runMigrations();
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM rag.documents');
  if (rows[0].n > 0) throw new Error('O banco de avaliação precisa estar vazio, para outros documentos não mudarem o resultado.');

  await ingestSamples();
  await seedSampleEvalCases();
  const started = await startEvalRun('CI', true);
  if ('error' in started) throw new Error(started.error);

  const deadline = Date.now() + RUN_TIMEOUT_MS;
  for (;;) {
    const run = await getEvalRun(started.id);
    if (run.status === 'failed') throw new Error(`A rodada falhou: ${run.error}`);
    if (run.status === 'done') {
      const cost = await db.query<{ usd: number }>('SELECT coalesce(sum(cost_usd), 0)::float AS usd FROM rag.usage_operations');
      return { run, costUsd: cost.rows[0].usd };
    }
    if (Date.now() > deadline) throw new Error('A rodada passou do tempo máximo.');
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

type Run = Awaited<ReturnType<typeof measure>>['run'];

function compare({ metrics }: Run) {
  const measured: Record<string, number> = {
    hitAt1: metrics.stages.reranked.hitAt1,
    hitAt3: metrics.stages.reranked.hitAt3,
    leaks: metrics.access.leaks,
    faithfulness: metrics.answers.faithfulness,
    blocked: metrics.answers.blocked,
    noContext: metrics.answers.noContext,
    skipped: metrics.skippedCases,
    errors: metrics.answers.errors,
  };
  return Object.entries(thresholds).map(([key, limit]) => {
    const value = measured[key];
    // Uma métrica que o script não conhece reprova: um erro de digitação não pode desligar a barreira.
    const ok = value !== undefined && (limit.min === undefined || value >= limit.min) && (limit.max === undefined || value <= limit.max);
    return { ...limit, value, ok };
  });
}

const number = (n: number | undefined) => (n === undefined ? 'não medido' : n.toLocaleString('pt-BR', { maximumFractionDigits: 3 }));

/** O relatório que aparece na página da execução no GitHub. */
function report(checks: ReturnType<typeof compare>, run: Run, costUsd: number): string {
  const lines = [
    `## Evals do RAG: ${checks.every((c) => c.ok) ? '✅ aprovado' : '❌ reprovado, o deploy não sai'}`,
    '',
    '| | Métrica | Medido | Limite | Por quê |',
    '|---|---|---|---|---|',
    ...checks.map(
      (c) => `| ${c.ok ? '✅' : '❌'} | ${c.label} | ${number(c.value)} | ${c.min !== undefined ? `≥ ${number(c.min)}` : `≤ ${number(c.max)}`} | ${c.why} |`
    ),
    '',
    `${run.metrics.relevantCases} perguntas com resposta, ${run.metrics.access.restrictedCases} de acesso restrito. Custo da rodada: US$ ${costUsd.toFixed(3)}.`,
  ];
  type Result = (typeof run.results)[number];
  const attention = run.results.filter(
    (r: Result) => r.leaked || (r.kind === 'relevant' && (r.ranks.reranked !== 1 || r.answer?.verdict !== 'passed'))
  );
  if (attention.length) {
    lines.push('', '### Casos para olhar', '', '| Pergunta | Posição | Resposta |', '|---|---|---|');
    for (const r of attention) {
      lines.push(`| ${r.question} | ${r.leaked ? 'VAZOU' : (r.ranks.reranked ?? 'não achou')} | ${r.answer?.error ?? r.answer?.verdict ?? '—'} |`);
    }
  }
  return lines.join('\n');
}

try {
  const { run, costUsd } = await measure();
  const checks = compare(run);
  const text = report(checks, run, costUsd);
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  if (!checks.every((c) => c.ok)) process.exitCode = 1;
} catch (error) {
  console.error('Evals não concluídos:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool?.end();
  await database.stop();
}
