/**
 * Indicadores das perguntas, calculados em cima de rag.ask_runs: é o que a etapa
 * "Observabilidade" mostra. Todo indicador vai com o tamanho da amostra, porque
 * um p95 de cinco perguntas não diz nada.
 */
import { exportsToAzure } from '../observability/tracing';
import { pool } from '../db/pool';

export interface AskMetrics {
  days: number;
  questions: number;
  errors: number;
  verdicts: Record<string, number>;
  /** Sem as perguntas que falharam: um erro rápido deixaria a latência bonita. */
  latency: { sample: number; p50: number | null; p95: number | null };
  cost: { sample: number; avgUsd: number | null; totalUsd: number };
  /** Sem os acertos do cache: a nota deles é a da resposta original. */
  faithfulness: { sample: number; avg: number | null };
  cache: { lookups: number; hits: number };
  answers: { generated: number; secondAttempts: number };
  feedback: { up: number; down: number };
  stages: { node: string; sample: number; p50: number; p95: number }[];
  exportsToAzure: boolean;
}

export async function askMetrics(days: number): Promise<AskMetrics> {
  const period = `created_at >= now() - $1 * interval '1 day'`;
  const [totals, verdicts, stages] = await Promise.all([
    pool!.query(
      `SELECT count(*)::int AS questions,
              count(*) FILTER (WHERE verdict = 'error')::int AS errors,
              count(*) FILTER (WHERE verdict <> 'error')::int AS latency_sample,
              percentile_cont(ARRAY[0.5, 0.95]) WITHIN GROUP (ORDER BY total_ms) FILTER (WHERE verdict <> 'error') AS latency,
              count(cost_usd)::int AS cost_sample,
              avg(cost_usd) AS cost_avg,
              coalesce(sum(cost_usd), 0) AS cost_total,
              count(faithfulness) FILTER (WHERE cache->>'status' IS DISTINCT FROM 'hit')::int AS faithfulness_sample,
              avg(faithfulness) FILTER (WHERE cache->>'status' IS DISTINCT FROM 'hit') AS faithfulness_avg,
              count(*) FILTER (WHERE cache->>'status' IN ('hit', 'miss'))::int AS cache_lookups,
              count(*) FILTER (WHERE cache->>'status' = 'hit')::int AS cache_hits,
              count(*) FILTER (WHERE attempts > 0)::int AS generated,
              count(*) FILTER (WHERE attempts > 1)::int AS second_attempts,
              count(*) FILTER (WHERE feedback = 1)::int AS up,
              count(*) FILTER (WHERE feedback = -1)::int AS down
         FROM rag.ask_runs WHERE ${period}`,
      [days]
    ),
    pool!.query<{ verdict: string; questions: number }>(
      `SELECT verdict, count(*)::int AS questions FROM rag.ask_runs WHERE ${period} GROUP BY verdict`,
      [days]
    ),
    pool!.query<{ node: string; sample: number; latency: [number, number] }>(
      `SELECT s.node, count(*)::int AS sample,
              percentile_cont(ARRAY[0.5, 0.95]) WITHIN GROUP (ORDER BY s.ms) AS latency
         FROM rag.ask_runs CROSS JOIN jsonb_to_recordset(steps) AS s(node text, ms int)
        WHERE ${period} AND verdict <> 'error'
        GROUP BY s.node`,
      [days]
    ),
  ]);
  const t = totals.rows[0];
  return {
    days,
    questions: t.questions,
    errors: t.errors,
    verdicts: Object.fromEntries(verdicts.rows.map((r) => [r.verdict, r.questions])),
    latency: { sample: t.latency_sample, p50: t.latency?.[0] ?? null, p95: t.latency?.[1] ?? null },
    cost: { sample: t.cost_sample, avgUsd: t.cost_avg, totalUsd: t.cost_total },
    faithfulness: { sample: t.faithfulness_sample, avg: t.faithfulness_avg },
    cache: { lookups: t.cache_lookups, hits: t.cache_hits },
    answers: { generated: t.generated, secondAttempts: t.second_attempts },
    feedback: { up: t.up, down: t.down },
    stages: stages.rows.map((r) => ({ node: r.node, sample: r.sample, p50: r.latency[0], p95: r.latency[1] })),
    exportsToAzure,
  };
}

/** Grava ou desfaz o voto. false se a pergunta não existe. */
export async function saveFeedback(runId: string, value: 1 | -1 | null): Promise<boolean> {
  const { rowCount } = await pool!.query(
    'UPDATE rag.ask_runs SET feedback = $2, feedback_at = CASE WHEN $2::smallint IS NULL THEN NULL ELSE now() END WHERE id = $1',
    [runId, value]
  );
  return rowCount === 1;
}
