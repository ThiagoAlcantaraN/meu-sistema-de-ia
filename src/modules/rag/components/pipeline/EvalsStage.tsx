import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Loader2, Play, ShieldCheck, ShieldX, Trash2, XCircle } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import {
  ragApi,
  type EvalCase,
  type EvalCaseResult,
  type AnswerMetrics,
  type CaseAnswer,
  type EvalRun,
  type EvalStage,
  type StageMetrics,
} from '../../api/ragApi';
import { StageSection } from './StageSection';

type Metric = keyof StageMetrics;

const METRICS: { id: Metric; label: string; help: string }[] = [
  { id: 'hitAt3', label: 'Hit@3', help: 'perguntas com a evidência entre os 3 primeiros' },
  { id: 'hitAt1', label: 'Hit@1', help: 'perguntas com a evidência em primeiro' },
  { id: 'hitAt5', label: 'Hit@5', help: 'perguntas com a evidência entre os 5 primeiros' },
  { id: 'mrr', label: 'MRR', help: 'média de 1/posição da evidência' },
];

const STAGE_LABELS: Record<EvalStage, string> = {
  lexical: 'Palavras',
  semantic: 'Embeddings',
  hybrid: 'Híbrida (RRF)',
  reranked: 'Reranking',
};
const STAGES = Object.keys(STAGE_LABELS) as EvalStage[];

/** Cores validadas (contraste e daltonismo) para as duas rodadas comparadas. */
const BASELINE_COLOR = '#d97706';
const CANDIDATE_COLOR = '#2563eb';

/** Uma pergunta "acerta" quando a evidência fica entre os 3 primeiros depois do rerank. */
const HIT_CUTOFF = 3;

const pct = (v: number) => `${Math.round(v * 100)}%`;
const fmt = (metric: Metric, v: number) => (metric === 'mrr' ? v.toFixed(2) : pct(v));
const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/* ------------------------------------------------------------------ gráficos */

const CHART_W = 640;
const CHART_H = 240;
const PAD = { top: 24, right: 12, bottom: 34, left: 40 };
const PLOT_W = CHART_W - PAD.left - PAD.right;
const PLOT_H = CHART_H - PAD.top - PAD.bottom;
const y = (v: number) => PAD.top + PLOT_H * (1 - v);
const TICKS = [0, 0.25, 0.5, 0.75, 1];

const Axis: React.FC<{ metric: Metric }> = ({ metric }) => (
  <>
    {TICKS.map((t) => (
      <g key={t}>
        <line x1={PAD.left} x2={CHART_W - PAD.right} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
        <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[10px]">
          {fmt(metric, t)}
        </text>
      </g>
    ))}
  </>
);

/** Barras agrupadas: as 4 etapas da pipeline, rodada anterior × rodada nova. */
const ComparisonChart: React.FC<{ baseline: EvalRun | null; candidate: EvalRun; metric: Metric }> = ({
  baseline,
  candidate,
  metric,
}) => {
  const [hover, setHover] = useState<EvalStage | null>(null);
  const band = PLOT_W / STAGES.length;
  const barW = 24;
  const runs = baseline ? [baseline, candidate] : [candidate];
  const colors = baseline ? [BASELINE_COLOR, CANDIDATE_COLOR] : [CANDIDATE_COLOR];

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="w-full" role="img" aria-label={`Comparação de ${metric} por etapa`}>
        <Axis metric={metric} />
        {STAGES.map((stage, i) => {
          const cx = PAD.left + band * i + band / 2;
          const groupW = runs.length * barW + (runs.length - 1) * 2;
          return (
            <g key={stage} onMouseEnter={() => setHover(stage)} onMouseLeave={() => setHover(null)}>
              {/* Alvo de hover maior que as barras */}
              <rect x={cx - band / 2} y={PAD.top} width={band} height={PLOT_H} fill={hover === stage ? '#f8fafc' : 'transparent'} />
              {runs.map((run, r) => {
                const value = run.metrics?.stages[stage][metric] ?? 0;
                const x = cx - groupW / 2 + r * (barW + 2);
                const top = y(value);
                const h = Math.max(0, y(0) - top);
                const radius = Math.min(4, h);
                const isCandidate = run === candidate;
                return (
                  <g key={run.id}>
                    <path
                      d={`M${x},${y(0)} V${top + radius} Q${x},${top} ${x + radius},${top} H${x + barW - radius} Q${x + barW},${top} ${x + barW},${top + radius} V${y(0)} Z`}
                      fill={colors[r]}
                    />
                    {isCandidate && (
                      <text x={x + barW / 2} y={top - 5} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
                        {fmt(metric, value)}
                      </text>
                    )}
                  </g>
                );
              })}
              <text x={cx} y={CHART_H - PAD.bottom + 16} textAnchor="middle" className="fill-slate-600 text-[11px]">
                {STAGE_LABELS[stage]}
              </text>
            </g>
          );
        })}
        <line x1={PAD.left} x2={CHART_W - PAD.right} y1={y(0)} y2={y(0)} stroke="#cbd5e1" strokeWidth={1} />
      </svg>
      {hover && (
        <div className="pointer-events-none absolute right-2 top-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] shadow-md">
          <p className="font-semibold text-slate-900">{STAGE_LABELS[hover]}</p>
          {runs.map((run, r) => (
            <p key={run.id} className="flex items-center gap-1.5 text-slate-700">
              <span className="h-2 w-2 rounded-sm" style={{ background: colors[r] }} />
              {run.label}: <span className="font-mono font-semibold">{fmt(metric, run.metrics?.stages[hover][metric] ?? 0)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
};

/** Linha do histórico: a métrica depois do rerank em cada rodada concluída. */
const HistoryChart: React.FC<{ runs: EvalRun[]; metric: Metric; highlight: string[] }> = ({ runs, metric, highlight }) => {
  const [hover, setHover] = useState<number | null>(null);
  const H = 150;
  const top = 18;
  const bottom = 26;
  const plotH = H - top - bottom;
  const yy = (v: number) => top + plotH * (1 - v);
  // Margem dos dois lados para o primeiro e o último ponto não encostarem na borda.
  const inset = 28;
  const step = runs.length > 1 ? (PLOT_W - inset * 2) / (runs.length - 1) : 0;
  const xx = (i: number) => (runs.length > 1 ? PAD.left + inset + step * i : PAD.left + PLOT_W / 2);
  const values = runs.map((r) => r.metrics?.stages.reranked[metric] ?? 0);
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${xx(i)},${yy(v)}`).join(' ');

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${CHART_W} ${H}`} className="w-full" role="img" aria-label={`Histórico de ${metric} depois do reranking`}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={CHART_W - PAD.right} y1={yy(t)} y2={yy(t)} stroke="#e2e8f0" strokeWidth={1} />
            <text x={PAD.left - 6} y={yy(t)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[10px]">
              {fmt(metric, t)}
            </text>
          </g>
        ))}
        <path d={path} fill="none" stroke={CANDIDATE_COLOR} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {runs.map((run, i) => (
          <g key={run.id} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect x={xx(i) - Math.max(step / 2, 12)} y={top} width={Math.max(step, 24)} height={plotH} fill="transparent" />
            <circle
              cx={xx(i)}
              cy={yy(values[i])}
              r={highlight.includes(run.id) || hover === i ? 5 : 4}
              fill={CANDIDATE_COLOR}
              stroke="#fff"
              strokeWidth={2}
            />
            <text x={xx(i)} y={H - 8} textAnchor="middle" className="fill-slate-500 font-mono text-[9px]">
              {run.build_commit}
            </text>
          </g>
        ))}
        {values.length > 0 && (
          <text x={xx(values.length - 1)} y={yy(values[values.length - 1]) - 9} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
            {fmt(metric, values[values.length - 1])}
          </text>
        )}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute right-2 top-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] shadow-md">
          <p className="font-semibold text-slate-900">{runs[hover].label}</p>
          <p className="text-slate-600">
            {when(runs[hover].started_at)} · commit <span className="font-mono">{runs[hover].build_commit}</span>
          </p>
          <p className="text-slate-700">
            {METRICS.find((m) => m.id === metric)!.label} depois do rerank:{' '}
            <span className="font-mono font-semibold">{fmt(metric, values[hover])}</span>
          </p>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------- o que mudou entre rodadas */

/** Fidelidade de uma pergunta: afirmações apoiadas ou por que não houve resposta. */
const AnswerCell: React.FC<{ answer: CaseAnswer | null }> = ({ answer }) => {
  if (!answer) return <span className="text-slate-400">—</span>;
  if (answer.verdict === 'no-context') return <span className="text-amber-700">Sem contexto</span>;
  if (answer.verdict === 'error') return <span className="text-slate-500" title={answer.error}>Não medida</span>;
  const ok = answer.supported === answer.claims && answer.citationsOk;
  return (
    <span className={`inline-flex items-center gap-1 font-mono tabular-nums ${ok ? 'text-emerald-700' : 'text-rose-700'}`}>
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
      {answer.supported}/{answer.claims}
      {!answer.citationsOk && <span className="font-sans"> · citação inválida</span>}
    </span>
  );
};

/** Quadro de fidelidade: anterior × nova, quando as rodadas mediram as respostas. */
const AnswerComparison: React.FC<{ baseline: EvalRun | null; candidate: EvalRun }> = ({ baseline, candidate }) => {
  const now = candidate.metrics?.answers;
  const before = baseline?.metrics?.answers;
  if (!now && !before) {
    return (
      <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-3 text-[11px] text-slate-500">
        Estas rodadas mediram só a recuperação. Para ver a fidelidade das respostas (alucinação), marque “Medir também a
        fidelidade das respostas” ao rodar.
      </p>
    );
  }
  const rows: { label: string; help: string; get: (m: AnswerMetrics) => number; format: (v: number) => string; higherIsBetter: boolean }[] = [
    {
      label: 'Fidelidade média',
      help: 'afirmações apoiadas pelos trechos / total',
      get: (m) => m.faithfulness,
      format: (v) => `${Math.round(v * 100)}%`,
      higherIsBetter: true,
    },
    { label: 'Respostas com alucinação', help: 'ao menos uma afirmação sem apoio', get: (m) => m.hallucinated, format: String, higherIsBetter: false },
    { label: 'Bloqueadas pelos guardrails', help: 'o usuário receberia um aviso', get: (m) => m.blocked, format: String, higherIsBetter: false },
    { label: 'Sem contexto', help: 'nenhum trecho acima da nota mínima', get: (m) => m.noContext, format: String, higherIsBetter: false },
    { label: 'Tempo médio da resposta', help: 'só a geração', get: (m) => m.avgAnswerMs, format: (v) => `${Math.round(v)} ms`, higherIsBetter: false },
  ];
  return (
    <div className="mt-4 rounded-lg border border-slate-200 p-3">
      <p className="text-[11px] font-semibold text-slate-800">Fidelidade das respostas (guardrails de saída)</p>
      <p className="text-[11px] text-slate-500">
        {now ? `${now.evaluated} resposta(s) verificada(s) na rodada nova${now.errors ? `, ${now.errors} sem verificação` : ''}.` : 'A rodada nova não mediu as respostas.'}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[480px] text-left text-[11px]">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-1.5 pr-2 font-medium">Métrica</th>
              {baseline && <th className="py-1.5 pr-2 font-medium">Anterior</th>}
              <th className="py-1.5 pr-2 font-medium">Nova</th>
              {baseline && <th className="py-1.5 font-medium">Variação</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const a = before ? row.get(before) : null;
              const b = now ? row.get(now) : null;
              const delta = a !== null && b !== null ? b - a : null;
              const tiny = delta !== null && Math.abs(delta) < (row.format(1) === '100%' ? 0.005 : 0.5);
              const better = delta !== null && (row.higherIsBetter ? delta > 0 : delta < 0);
              return (
                <tr key={row.label}>
                  <td className="py-1.5 pr-2 text-slate-700">
                    {row.label} <span className="text-slate-400">· {row.help}</span>
                  </td>
                  {baseline && <td className="py-1.5 pr-2 font-mono tabular-nums text-slate-700">{a === null ? '—' : row.format(a)}</td>}
                  <td className="py-1.5 pr-2 font-mono font-semibold tabular-nums text-slate-900">{b === null ? '—' : row.format(b)}</td>
                  {baseline && (
                    <td className={`py-1.5 font-mono tabular-nums ${delta === null || tiny ? 'text-slate-500' : better ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {delta === null ? '—' : tiny ? '=' : `${delta > 0 ? '+' : ''}${row.format(delta)} · ${better ? 'melhorou' : 'piorou'}`}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

function configChanges(a: EvalRun, b: EvalRun): string[] {
  const changes: string[] = [];
  if (a.config.answerPrompt && b.config.answerPrompt && a.config.answerPrompt !== b.config.answerPrompt)
    changes.push(`Prompt de resposta: ${a.config.answerPrompt} → ${b.config.answerPrompt}`);
  if (Boolean(a.config.measureAnswers) !== Boolean(b.config.measureAnswers))
    changes.push(`Fidelidade das respostas: ${a.config.measureAnswers ? 'medida' : 'não medida'} → ${b.config.measureAnswers ? 'medida' : 'não medida'}`);
  if (a.build_commit !== b.build_commit) changes.push(`Código: commit ${a.build_commit} → ${b.build_commit}`);
  if (a.config.embeddingModel !== b.config.embeddingModel)
    changes.push(`Embedding: ${a.config.embeddingModel} → ${b.config.embeddingModel}`);
  if (a.config.rerankModel !== b.config.rerankModel) changes.push(`Rerank: ${a.config.rerankModel} → ${b.config.rerankModel}`);
  const docsA = new Map(a.config.documents.map((d) => [d.file_name, d]));
  const docsB = new Map(b.config.documents.map((d) => [d.file_name, d]));
  for (const [name, d] of docsB) {
    const before = docsA.get(name);
    if (!before) changes.push(`Documento novo: ${name} (${d.chunks} chunks)`);
    else if (before.chunk_size !== d.chunk_size || before.chunk_overlap !== d.chunk_overlap)
      changes.push(`${name}: chunk ${before.chunk_size}/${before.chunk_overlap} → ${d.chunk_size}/${d.chunk_overlap} (tamanho/overlap)`);
  }
  for (const name of docsA.keys()) if (!docsB.has(name)) changes.push(`Documento removido: ${name}`);
  if (a.config.evalCases !== b.config.evalCases) changes.push(`Casos de avaliação: ${a.config.evalCases} → ${b.config.evalCases}`);
  return changes;
}

const rankCell = (rank: number | null) =>
  rank === null ? (
    <span className="text-slate-400">—</span>
  ) : (
    <span className={rank <= HIT_CUTOFF ? 'font-semibold text-slate-900' : 'text-slate-600'}>{rank}º</span>
  );

const hit = (r: EvalCaseResult | undefined) => !!r && r.ranks.reranked !== null && r.ranks.reranked <= HIT_CUTOFF;

const CaseVerdict: React.FC<{ result: EvalCaseResult; previous?: EvalCaseResult }> = ({ result, previous }) => {
  if (result.kind === 'restricted') {
    return result.leaked ? (
      <span className="inline-flex items-center gap-1 text-rose-700">
        <ShieldX className="h-3.5 w-3.5" /> Vazou
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-emerald-700">
        <ShieldCheck className="h-3.5 w-3.5" /> Bloqueado
      </span>
    );
  }
  const now = hit(result);
  if (previous && hit(previous) && !now)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
        <AlertTriangle className="h-3.5 w-3.5" /> Regressão
      </span>
    );
  if (previous && !hit(previous) && now)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" /> Melhorou
      </span>
    );
  return now ? (
    <span className="inline-flex items-center gap-1 text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5" /> Acertou
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-rose-700">
      <XCircle className="h-3.5 w-3.5" /> Errou
    </span>
  );
};

/* ------------------------------------------------------------------- etapa */

interface EvalsStageProps {
  ready: boolean;
}

/**
 * Etapa 5 da pipeline: avaliação contínua. Um conjunto fixo de perguntas com a
 * evidência esperada roda contra a pipeline real; cada rodada fica gravada com
 * a versão do código e a configuração, para comparar a release nova com a
 * anterior depois de subir um documento ou mudar qualquer parâmetro.
 */
export const EvalsStage: React.FC<EvalsStageProps> = ({ ready }) => {
  const [runs, setRuns] = useState<EvalRun[]>([]);
  const [cases, setCases] = useState<EvalCase[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [measureAnswers, setMeasureAnswers] = useState(false);
  const [starting, setStarting] = useState(false);
  const [metric, setMetric] = useState<Metric>('hitAt3');
  const [baselineId, setBaselineId] = useState<string | null>(null);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, EvalCaseResult[]>>({});
  const [showCases, setShowCases] = useState(false);
  const [draft, setDraft] = useState({ question: '', expectedEvidence: '', accessProfile: 'Diretoria & Segurança' as AccessProfile, kind: 'relevant' as EvalCase['kind'] });

  const refresh = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([ragApi.evalRuns(), ragApi.evalCases()]);
      setRuns(r);
      setCases(c);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const running = runs.find((r) => r.status === 'running');

  // Enquanto uma rodada roda, acompanha o progresso.
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(refresh, 1500);
    return () => window.clearInterval(timer);
  }, [running, refresh]);

  const done = useMemo(() => runs.filter((r) => r.status === 'done' && r.metrics), [runs]);
  const candidate = done.find((r) => r.id === candidateId) ?? done[0] ?? null;
  const baseline =
    done.find((r) => r.id === baselineId && r.id !== candidate?.id) ??
    (candidate ? done[done.indexOf(candidate) + 1] : undefined) ??
    null;

  // Resultado por pergunta das duas rodadas comparadas.
  useEffect(() => {
    for (const run of [candidate, baseline]) {
      if (run && !details[run.id]) {
        ragApi
          .evalRun(run.id)
          .then((d) => setDetails((prev) => ({ ...prev, [run.id]: d.results })))
          .catch((e: Error) => setError(e.message));
      }
    }
  }, [candidate, baseline, details]);

  const startRun = async () => {
    setStarting(true);
    setError(null);
    try {
      const { id } = await ragApi.startEvalRun(label, measureAnswers);
      setLabel('');
      setCandidateId(id);
      setBaselineId(null);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const addCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await ragApi.addEvalCase(draft);
      setDraft((d) => ({ ...d, question: '', expectedEvidence: '' }));
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const removeCase = async (id: string) => {
    try {
      await ragApi.removeEvalCase(id);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const failedRun = runs[0]?.status === 'failed' ? runs[0] : null;
  const candidateResults = candidate ? details[candidate.id] : undefined;
  const baselineByQuestion = new Map((baseline ? details[baseline.id] ?? [] : []).map((r) => [r.question, r]));
  const regressions = candidateResults?.filter((r) => r.kind === 'relevant' && hit(baselineByQuestion.get(r.question)) && !hit(r)).length ?? 0;
  const changes = candidate && baseline ? configChanges(baseline, candidate) : [];
  const metricInfo = METRICS.find((m) => m.id === metric)!;

  return (
    <div className="space-y-5">
      {/* 6.1 O que é medido */}
      <StageSection
        step="6.1"
        title="Conjunto de avaliação"
        description="Perguntas fixas, cada uma com o trecho do documento que a responde. A rodada faz a busca de verdade e mede em que posição esse trecho chegou em cada etapa. Os casos de acesso restrito verificam o contrário: o perfil não pode receber o trecho. Assim dá para subir um documento novo ou mudar um parâmetro e ver, com número, se a pipeline continua boa."
        aside={
          <button
            type="button"
            onClick={() => setShowCases((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-900"
          >
            {showCases ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Ver os {cases.length} casos
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 md:grid-cols-4">
          {METRICS.map((m) => (
            <div key={m.id} className="rounded-lg bg-slate-50 p-2.5">
              <p className="font-mono font-semibold text-slate-800">{m.label}</p>
              <p>{m.help}</p>
            </div>
          ))}
        </div>

        {showCases && (
          <div className="mt-4 space-y-3">
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-[11px]">
              {cases.map((c) => (
                <li key={c.id} className="flex items-start gap-3 px-3 py-2">
                  <span
                    className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      c.kind === 'restricted' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {c.kind === 'restricted' ? 'Acesso restrito' : 'Relevância'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-900">{c.question}</p>
                    <p className="text-slate-500">
                      Perfil {c.access_profile} · evidência: <q className="font-mono text-[10px]">{c.expected_evidence}</q>
                    </p>
                  </div>
                  {!c.is_sample && (
                    <button type="button" onClick={() => removeCase(c.id)} aria-label="Remover caso" className="text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
              {cases.length === 0 && <li className="px-3 py-3 text-slate-500">Indexe os documentos de exemplo para criar os casos.</li>}
            </ul>
            <form onSubmit={addCase} className="grid grid-cols-1 gap-2 md:grid-cols-[2fr_1.3fr_1fr_1fr_auto]">
              <input
                value={draft.question}
                onChange={(e) => setDraft({ ...draft, question: e.target.value })}
                placeholder="Pergunta sobre o documento novo"
                aria-label="Pergunta do caso"
                className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
              <input
                value={draft.expectedEvidence}
                onChange={(e) => setDraft({ ...draft, expectedEvidence: e.target.value })}
                placeholder="Trecho que responde (literal)"
                aria-label="Trecho de evidência"
                className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
              <select
                value={draft.accessProfile}
                onChange={(e) => setDraft({ ...draft, accessProfile: e.target.value as AccessProfile })}
                aria-label="Perfil do caso"
                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
              >
                {ACCESS_PROFILES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <select
                value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as EvalCase['kind'] })}
                aria-label="Tipo do caso"
                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
              >
                <option value="relevant">Tem que achar</option>
                <option value="restricted">Não pode ver</option>
              </select>
              <button
                type="submit"
                disabled={!ready || !draft.question.trim() || draft.expectedEvidence.trim().length < 4}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
              >
                Adicionar
              </button>
            </form>
          </div>
        )}
      </StageSection>

      {/* 6.2 Rodadas */}
      <StageSection
        step="6.2"
        title="Rodar uma nova avaliação"
        description="A rodada usa os documentos e os parâmetros que estão no banco agora e grava o commit do código. Dê um nome que diga o que mudou, por exemplo “depois do contrato novo” ou “overlap 140”."
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={80}
            placeholder={`Rodada #${runs.length + 1}`}
            aria-label="Nome da rodada"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={startRun}
            disabled={!ready || starting || !!running || cases.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
          >
            {running || starting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Rodar nova rodada
          </button>
        </div>
        <label className="mt-2 flex items-start gap-2 text-[11px] text-slate-600">
          <input
            type="checkbox"
            checked={measureAnswers}
            onChange={(e) => setMeasureAnswers(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 accent-blue-600"
          />
          <span>
            <strong className="font-medium text-slate-800">Medir também a fidelidade das respostas.</strong> Em cada pergunta o
            Claude responde e os guardrails de saída conferem a resposta, como no chat. Mostra se a mudança aumentou a
            alucinação. Leva cerca de 1 minuto a mais.
          </span>
        </label>
        {running && (
          <div className="mt-3">
            <div className="flex justify-between text-[11px] text-slate-600">
              <span>{running.label}: avaliando as perguntas…</span>
              <span className="font-mono tabular-nums">
                {running.progress}/{running.total}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${(running.progress / Math.max(1, running.total)) * 100}%` }} />
            </div>
          </div>
        )}
        {failedRun && (
          <p className="mt-3 flex items-center gap-1.5 rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">
            <XCircle className="h-3.5 w-3.5" /> {failedRun.label} falhou: {failedRun.error}
          </p>
        )}
        {error && <p className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">{error}</p>}
      </StageSection>

      {/* 6.3 Comparação */}
      <StageSection
        step="6.3"
        title="Comparação entre rodadas"
        description={
          candidate
            ? `${metricInfo.label}: ${metricInfo.help}, em cada etapa da pipeline.`
            : 'Ainda não há rodadas concluídas. Rode a primeira para ter a linha de base.'
        }
        aside={
          candidate ? (
            <div className="flex shrink-0 rounded-md border border-slate-200 p-0.5" role="group" aria-label="Métrica">
              {METRICS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetric(m.id)}
                  aria-pressed={metric === m.id}
                  className={`rounded px-2 py-1 font-mono text-[11px] ${metric === m.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          ) : undefined
        }
      >
        {candidate && candidate.metrics && (
          <>
            <div className="mb-3 grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
              {[
                { color: BASELINE_COLOR, title: 'Rodada anterior', run: baseline, set: setBaselineId },
                { color: CANDIDATE_COLOR, title: 'Rodada nova', run: candidate, set: setCandidateId },
              ].map(({ color, title, run, set }) => (
                <label key={title} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: color }} />
                  <span className="shrink-0 font-medium text-slate-700">{title}</span>
                  <select
                    value={run?.id ?? ''}
                    onChange={(e) => set(e.target.value)}
                    className="min-w-0 flex-1 bg-transparent text-slate-900 focus:outline-none"
                  >
                    {!run && <option value="">Nenhuma</option>}
                    {done.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} · {r.build_commit} · {when(r.started_at)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <ComparisonChart baseline={baseline} candidate={candidate} metric={metric} />

            {/* Tabela: a mesma informação do gráfico, com a variação */}
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-[11px]">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-1.5 pr-2 font-medium">Etapa</th>
                    {baseline && <th className="py-1.5 pr-2 font-medium">Anterior</th>}
                    <th className="py-1.5 pr-2 font-medium">Nova</th>
                    {baseline && <th className="py-1.5 font-medium">Variação</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {STAGES.map((stage) => {
                    const now = candidate.metrics!.stages[stage][metric];
                    const before = baseline?.metrics?.stages[stage][metric];
                    const delta = before === undefined ? 0 : now - before;
                    return (
                      <tr key={stage}>
                        <td className="py-1.5 pr-2 text-slate-700">{STAGE_LABELS[stage]}</td>
                        {baseline && <td className="py-1.5 pr-2 font-mono tabular-nums text-slate-700">{fmt(metric, before ?? 0)}</td>}
                        <td className="py-1.5 pr-2 font-mono font-semibold tabular-nums text-slate-900">{fmt(metric, now)}</td>
                        {baseline && (
                          <td
                            className={`py-1.5 font-mono tabular-nums ${
                              Math.abs(delta) < 0.005 ? 'text-slate-500' : delta > 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {Math.abs(delta) < 0.005 ? '=' : `${delta > 0 ? '▲ +' : '▼ '}${metric === 'mrr' ? delta.toFixed(2) : `${Math.round(delta * 100)} p.p.`}`}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Resumo da rodada nova */}
            <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] md:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Perguntas avaliadas</p>
                <p className="font-mono text-base font-semibold text-slate-900">{candidate.metrics.relevantCases}</p>
                {candidate.metrics.skippedCases > 0 && (
                  <p className="text-slate-500">{candidate.metrics.skippedCases} sem o documento no banco</p>
                )}
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Vazamentos de acesso</p>
                <p className={`inline-flex items-center gap-1 font-mono text-base font-semibold ${candidate.metrics.access.leaks ? 'text-rose-700' : 'text-slate-900'}`}>
                  {candidate.metrics.access.leaks ? <ShieldX className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4 text-emerald-600" />}
                  {candidate.metrics.access.leaks}/{candidate.metrics.access.restrictedCases}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Regressões</p>
                <p className={`inline-flex items-center gap-1 font-mono text-base font-semibold ${regressions ? 'text-rose-700' : 'text-slate-900'}`}>
                  {regressions > 0 && <AlertTriangle className="h-4 w-4" />}
                  {baseline ? regressions : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Latência média por pergunta</p>
                <p className="font-mono text-[11px] text-slate-800">
                  SQL {candidate.metrics.avgLatencyMs.hybridSql} ms · rerank {candidate.metrics.avgLatencyMs.rerank} ms
                </p>
              </div>
            </div>

            <AnswerComparison baseline={baseline} candidate={candidate} />

            {baseline && (
              <div className="mt-4 rounded-lg border border-slate-200 p-3 text-[11px]">
                <p className="font-semibold text-slate-800">O que mudou entre as duas rodadas</p>
                {changes.length ? (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
                    {changes.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-slate-500">Mesmo código, documentos e parâmetros: a diferença, se houver, vem só dos modelos.</p>
                )}
              </div>
            )}
          </>
        )}
      </StageSection>

      {/* 6.4 Por pergunta e histórico */}
      {candidate && (
        <StageSection
          step="6.4"
          title="Resultado por pergunta"
          description={`Posição do trecho certo em cada etapa da rodada “${candidate.label}”. Acerto é o trecho entre os ${HIT_CUTOFF} primeiros depois do reranking, que é o que vai para o prompt.`}
        >
          {!candidateResults ? (
            <p className="text-[11px] text-slate-500">Carregando…</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-[11px]">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-1.5 pr-2 font-medium">Pergunta</th>
                    <th className="py-1.5 pr-2 font-medium">Resultado</th>
                    {candidate.config.measureAnswers && <th className="py-1.5 pr-2 font-medium">Fidelidade</th>}
                    {STAGES.map((s) => (
                      <th key={s} className="py-1.5 pr-2 font-medium">
                        {STAGE_LABELS[s]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {candidateResults.map((r) => (
                    <tr key={r.question}>
                      <td className="max-w-[22rem] py-1.5 pr-2">
                        <p className="text-slate-800">{r.question}</p>
                        <p className="text-[10px] text-slate-500">Perfil {r.access_profile}</p>
                      </td>
                      <td className="whitespace-nowrap py-1.5 pr-2">
                        <CaseVerdict result={r} previous={baselineByQuestion.get(r.question)} />
                      </td>
                      {candidate.config.measureAnswers && (
                        <td className="whitespace-nowrap py-1.5 pr-2">
                          <AnswerCell answer={r.answer} />
                        </td>
                      )}
                      {r.kind === 'restricted' ? (
                        <td colSpan={4} className="py-1.5 pr-2 text-slate-500">
                          Caso de acesso: o trecho não pode aparecer para este perfil
                        </td>
                      ) : (
                        STAGES.map((s) => (
                          <td key={s} className="py-1.5 pr-2 font-mono tabular-nums">
                            {rankCell(r.ranks[s])}
                          </td>
                        ))
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {done.length > 1 && (
            <div className="mt-5">
              <p className="text-[11px] font-semibold text-slate-800">
                Histórico: {metricInfo.label} depois do reranking, por rodada (commit embaixo)
              </p>
              <HistoryChart runs={[...done].reverse()} metric={metric} highlight={[candidate.id, baseline?.id ?? '']} />
            </div>
          )}
        </StageSection>
      )}
    </div>
  );
};
