import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QuotaNote, useQuota } from './useQuota';
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, ChevronRight, Loader2, Play, ShieldCheck, ShieldX, Trash2, XCircle } from 'lucide-react';
import { GoldenAnswers } from './GoldenAnswers';
import { GoldenGuide } from './GoldenGuide';
import { GoldenResults } from './GoldenResults';
import { GOLDEN_CASES, GOLDEN_VERSIONS, type GoldenVersion } from '../../data/goldenAnswers';
import { changeOf, goldenScore } from '../../engine/goldenReview';
import { useConfirm } from '../../../../shared/components/ConfirmDialog';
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
const PAD = { right: 12, left: 40 };
const PLOT_W = CHART_W - PAD.left - PAD.right;

/** Linha do histórico: a métrica depois do rerank em cada rodada concluída. */
const HistoryChart: React.FC<{ runs: EvalRun[]; metric: Metric; highlight: string[] }> = ({ runs, metric, highlight }) => {
  const [hover, setHover] = useState<number | null>(null);
  const H = 120;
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
            <text x={PAD.left - 6} y={yy(t)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-3xs">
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
            <text x={xx(i)} y={H - 8} textAnchor="middle" className="fill-slate-500 font-mono text-3xs">
              {when(run.started_at)}
            </text>
          </g>
        ))}
        {values.length > 0 && (
          <text x={xx(values.length - 1)} y={yy(values[values.length - 1]) - 9} textAnchor="middle" className="fill-slate-700 text-3xs font-semibold">
            {fmt(metric, values[values.length - 1])}
          </text>
        )}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute right-2 top-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-2xs shadow-md">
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

/** Número principal da rodada nova, com a variação em relação à anterior. */
const Kpi: React.FC<{
  label: string;
  help: string;
  value: string;
  before: string | null;
  delta: number | null;
  format: (d: number) => string;
  lowerIsBetter?: boolean;
  bad?: boolean;
}> = ({ label, help, value, before, delta, format, lowerIsBetter, bad }) => {
  const tiny = delta === null || Math.abs(delta) < 0.005;
  const better = delta !== null && (lowerIsBetter ? delta < 0 : delta > 0);
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-2xs font-medium text-slate-700">{label}</p>
      <p className={`mt-0.5 font-mono text-xl font-semibold tabular-nums ${bad ? 'text-rose-700' : 'text-slate-900'}`}>{value}</p>
      <p className="text-3xs leading-snug text-slate-500">
        {before !== null && (
          <>
            antes {before}
            {' · '}
            <span className={tiny ? '' : better ? 'font-medium text-emerald-700' : 'font-medium text-rose-700'}>
              {tiny ? 'igual' : `${delta! > 0 ? '+' : ''}${format(delta!)}`}
            </span>
            <br />
          </>
        )}
        {help}
      </p>
    </div>
  );
};

/** Barras finas por etapa: rodada anterior (laranja) e nova (azul), com os valores ao lado. */
const StageBars: React.FC<{ baseline: EvalRun | null; candidate: EvalRun; metric: Metric }> = ({ baseline, candidate, metric }) => (
  <div className="mt-4">
    <div className="mb-2 flex flex-wrap gap-3 text-3xs text-slate-600">
      {baseline && (
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm" style={{ background: BASELINE_COLOR }} /> {baseline.label}
        </span>
      )}
      <span className="inline-flex items-center gap-1">
        <span className="h-2 w-2 rounded-sm" style={{ background: CANDIDATE_COLOR }} /> {candidate.label}
      </span>
    </div>
    <ul className="space-y-2.5">
      {STAGES.map((stage) => {
        const now = candidate.metrics!.stages[stage][metric];
        const before = baseline?.metrics?.stages[stage][metric];
        const delta = before === undefined ? null : now - before;
        const tiny = delta === null || Math.abs(delta) < 0.005;
        return (
          <li key={stage} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 sm:grid-cols-[8.5rem_1fr_11rem]">
            <span className="text-2xs text-slate-700">{STAGE_LABELS[stage]}</span>
            <div className="space-y-[2px]">
              {before !== undefined && (
                <div className="h-2 rounded-full bg-slate-100" title={`${baseline!.label}: ${fmt(metric, before)}`}>
                  <div className="h-2 rounded-full" style={{ width: `${before * 100}%`, background: BASELINE_COLOR }} />
                </div>
              )}
              <div className="h-2 rounded-full bg-slate-100" title={`${candidate.label}: ${fmt(metric, now)}`}>
                <div className="h-2 rounded-full" style={{ width: `${now * 100}%`, background: CANDIDATE_COLOR }} />
              </div>
            </div>
            <span className="text-right font-mono text-2xs tabular-nums">
              {before !== undefined && <span className="text-slate-500">{fmt(metric, before)} → </span>}
              <span className="font-semibold text-slate-900">{fmt(metric, now)}</span>
              {!tiny && (
                <span className={`ml-1 ${delta! > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {delta! > 0 ? '▲' : '▼'}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  </div>
);

/** Fidelidade das respostas: anterior → nova, em linhas curtas. */
const AnswerSummary: React.FC<{ baseline: EvalRun | null; candidate: EvalRun }> = ({ baseline, candidate }) => {
  const now = candidate.metrics?.answers;
  const before = baseline?.metrics?.answers;
  if (!now && !before) {
    return (
      <p className="mt-2 text-2xs leading-relaxed text-slate-500">
        Estas rodadas mediram só a busca. Marque “Medir também a fidelidade das respostas” para ver se o agente alucina.
      </p>
    );
  }
  const rows: { label: string; get: (m: AnswerMetrics) => number; format: (v: number) => string; higherIsBetter?: boolean }[] = [
    { label: 'Fidelidade média', get: (m) => m.faithfulness, format: pct, higherIsBetter: true },
    { label: 'Com alucinação', get: (m) => m.hallucinated, format: String },
    { label: 'Bloqueadas pelos guardrails', get: (m) => m.blocked, format: String },
    { label: 'Sem contexto', get: (m) => m.noContext, format: String },
    { label: 'Tempo médio da resposta', get: (m) => m.avgAnswerMs, format: (v) => `${(v / 1000).toFixed(1)} s` },
  ];
  return (
    <>
      <p className="mt-0.5 text-2xs text-slate-500">
        {now ? `${now.evaluated} respostas conferidas pelos guardrails de saída.` : 'A rodada nova não mediu as respostas.'}
      </p>
      <dl className="mt-3 divide-y divide-slate-100 text-2xs">
        {rows.map((row) => {
          const a = before ? row.get(before) : null;
          const b = now ? row.get(now) : null;
          const delta = a !== null && b !== null ? b - a : null;
          const tiny = delta === null || Math.abs(delta) < 0.005;
          const better = delta !== null && (row.higherIsBetter ? delta > 0 : delta < 0);
          return (
            <div key={row.label} className="flex items-center justify-between gap-2 py-1.5">
              <dt className="text-slate-600">{row.label}</dt>
              <dd className="font-mono tabular-nums">
                {a !== null && <span className="text-slate-500">{row.format(a)} → </span>}
                <span className="font-semibold text-slate-900">{b === null ? '—' : row.format(b)}</span>
                {!tiny && <span className={`ml-1 ${better ? 'text-emerald-700' : 'text-rose-700'}`}>{better ? '▲' : '▼'}</span>}
              </dd>
            </div>
          );
        })}
      </dl>
    </>
  );
};

function configChanges(a: EvalRun, b: EvalRun): string[] {
  const changes: string[] = [];
  if ((a.config.golden ?? null) !== (b.config.golden ?? null)) changes.push(`Gabarito: ${a.config.golden ?? 'nenhum'} → ${b.config.golden ?? 'nenhum'}`);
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
  if (a.config.evalCases !== b.config.evalCases) changes.push(`Perguntas: ${a.config.evalCases} → ${b.config.evalCases}`);
  return changes;
}

const rankCell = (rank: number | null) =>
  rank === null ? (
    <span className="text-slate-400">—</span>
  ) : (
    <span className={rank <= HIT_CUTOFF ? 'font-semibold text-slate-900' : 'text-slate-600'}>{rank}º</span>
  );

/** Há um trecho certo para a busca achar? Os casos de acesso e os que o documento não responde ficam de fora. */
const searchable = (r: EvalCaseResult) => r.kind === 'relevant' && !r.answer?.graded?.outOfScope;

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

type RecordedRound = EvalRun & { results: EvalCaseResult[] };

/* ------------------------------------------------------------------- etapa */

interface EvalsStageProps {
  ready: boolean;
  /** Avisa o bloco de custos a cada caso avaliado. */
  onUsage?: () => void;
}

/**
 * Etapa 8 da pipeline: avaliação contínua. Um conjunto fixo de perguntas com a
 * evidência esperada roda contra a pipeline real; cada rodada fica gravada com
 * a versão do código e a configuração, para comparar a release nova com a
 * anterior depois de subir um documento ou mudar qualquer parâmetro.
 */
export const EvalsStage: React.FC<EvalsStageProps> = ({ ready, onUsage }) => {
  const { quota, refresh: refreshQuota } = useQuota(ready);
  const confirm = useConfirm();
  const [runs, setRuns] = useState<EvalRun[]>([]);
  const [cases, setCases] = useState<EvalCase[]>([]);
  const [loaded, setLoaded] = useState(false);
  /** As rodadas da simulação, para a tela nunca abrir vazia. */
  const [recorded, setRecorded] = useState<RecordedRound[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [measureAnswers, setMeasureAnswers] = useState(false);
  /** null = só os casos de busca cadastrados no banco. */
  const [golden, setGolden] = useState<GoldenVersion | null>('v01');
  const [starting, setStarting] = useState(false);
  const [metric, setMetric] = useState<Metric>('hitAt3');
  const [baselineId, setBaselineId] = useState<string | null>(null);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, EvalCaseResult[]>>({});
  const [showCases, setShowCases] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [draft, setDraft] = useState({ question: '', expectedEvidence: '', accessProfile: 'Diretoria & Segurança' as AccessProfile, kind: 'relevant' as EvalCase['kind'] });

  const refresh = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([ragApi.evalRuns(), ragApi.evalCases()]);
      setCases(c);
      setRuns(r);
      setLoaded(true);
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

  // O custo cresce a cada caso avaliado: atualiza o bloco de custos junto com o progresso.
  const onUsageRef = useRef(onUsage);
  onUsageRef.current = onUsage;
  const progressKey = running ? `${running.id}:${running.progress}` : 'idle';
  useEffect(() => {
    onUsageRef.current?.();
  }, [progressKey]);

  const live = useMemo(() => runs.filter((r) => r.status === 'done' && r.metrics), [runs]);
  const showRecorded = (loaded || !ready) && live.length === 0;
  useEffect(() => {
    if (!showRecorded || recorded.length > 0) return;
    import('../../data/recordedRounds.json')
      .then((file) => {
        const rounds = file.default as unknown as RecordedRound[];
        setDetails((prev) => ({ ...prev, ...Object.fromEntries(rounds.map((r) => [r.id, r.results])) }));
        setRecorded(rounds);
      })
      .catch(() => undefined);
  }, [showRecorded, recorded]);
  const done: EvalRun[] = showRecorded ? recorded : live;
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
      const { id } = await ragApi.startEvalRun(label, measureAnswers, golden);
      setLabel('');
      setCandidateId(id);
      setBaselineId(null);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
      refreshQuota();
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

  const removeCase = async (evalCase: EvalCase) => {
    const ok = await confirm({
      title: 'Remover este caso de avaliação?',
      message: `“${evalCase.question}” sai do conjunto e não entra nas próximas rodadas. As rodadas antigas continuam com o resultado dele.`,
      confirmLabel: 'Remover caso',
      danger: true,
    });
    if (!ok) return;
    const id = evalCase.id;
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
  const regressions = candidateResults?.filter((r) => searchable(r) && hit(baselineByQuestion.get(r.question)) && !hit(r)).length ?? 0;
  const changes = candidate && baseline ? configChanges(baseline, candidate) : [];
  const metricInfo = METRICS.find((m) => m.id === metric)!;

  const now = candidate?.metrics ?? null;
  const before = baseline?.metrics ?? null;
  const answersNow = now?.answers;
  const answersBefore = before?.answers;
  const relevantResults = candidateResults?.filter(searchable) ?? [];
  const hits = relevantResults.filter((r) => hit(r)).length;

  const goldenRun = Boolean(candidate?.config.golden);
  const score = goldenRun && candidateResults ? goldenScore(candidateResults) : null;
  const baselineResults = baseline ? details[baseline.id] : undefined;
  const scoreBefore = baseline?.config.golden && baselineResults ? goldenScore(baselineResults) : null;
  const gotWorse = goldenRun ? (candidateResults ?? []).filter((r) => changeOf(r, baselineByQuestion.get(r.question)) === 'piorou').length : 0;
  const rate = (s: { right: number; total: number }) => (s.total ? s.right / s.total : 0);

  const markReviewed = (question: string, correct: boolean | null) =>
    setDetails((prev) => ({
      ...prev,
      [candidate!.id]: prev[candidate!.id].map((r) =>
        r.question === question && r.answer?.graded ? { ...r, answer: { ...r.answer, graded: { ...r.answer.graded, human: correct } } } : r
      ),
    }));

  // Uma frase com o veredito da rodada nova.
  const verdict = !now
    ? null
    : regressions > 0 || now.access.leaks > 0 || gotWorse > 0
      ? {
          tone: 'border-rose-200 bg-rose-50 text-rose-900',
          Icon: AlertTriangle,
          text: [
            gotWorse > 0 ? `${gotWorse} resposta(s) que estavam certas agora estão erradas` : '',
            regressions > 0 ? `em ${regressions} pergunta(s) a busca perdeu o trecho certo` : '',
            now.access.leaks > 0 ? `${now.access.leaks} vazamento(s) de acesso` : '',
          ]
            .filter(Boolean)
            .join('; ')
            .replace(/^e/, 'E')
            .concat('. Veja o detalhe por pergunta abaixo.'),
        }
      : score && score.right < score.total
        ? {
            tone: 'border-amber-200 bg-amber-50 text-amber-900',
            Icon: AlertTriangle,
            text: `Nenhuma resposta piorou, mas ${score.total - score.right} de ${score.total} não batem com o gabarito.`,
          }
      : answersNow && answersNow.hallucinated > 0
        ? {
            tone: 'border-amber-200 bg-amber-50 text-amber-900',
            Icon: AlertTriangle,
            text: `A recuperação está boa, mas ${answersNow.hallucinated} resposta(s) tiveram afirmações sem apoio nos trechos.`,
          }
        : {
            tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
            Icon: ShieldCheck,
            text: baseline
              ? `${answersNow ? 'Nenhuma regressão, nenhum vazamento e nenhuma alucinação' : 'Nenhuma regressão e nenhum vazamento'}: a rodada nova está igual ou melhor que a anterior.`
              : 'Primeira rodada: ela vira a linha de base para as próximas.',
          };

  return (
    <div className="space-y-4">
      <GoldenGuide />
      <GoldenAnswers />

      {/* 8.3 Rodada e resultado */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="font-mono text-2xs font-semibold text-blue-700">8.3</p>
            <h2 className="text-sm font-semibold text-slate-900">Avaliação contínua</h2>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-slate-500">
              Montei {golden ? GOLDEN_CASES.length : cases.length} perguntas fixas que rodam contra a pipeline real. Depois de subir
              um documento ou mudar um parâmetro, rodo de novo e comparo com a rodada anterior.
            </p>
          </div>
          <div className="w-full lg:w-[30rem]">
            <div className="flex gap-2">
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={80}
                placeholder="O que mudou? Ex.: contrato novo"
                aria-label="Nome da rodada"
                className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={startRun}
                disabled={!ready || starting || !!running || (!golden && cases.length === 0) || !quota?.evals.allowed}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
              >
                {running || starting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                Rodar nova rodada
              </button>
            </div>
            <label className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs text-slate-600">
              Gabarito
              <select
                value={golden ?? ''}
                onChange={(e) => setGolden(GOLDEN_VERSIONS.find((v) => v === e.target.value) ?? null)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-2xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {GOLDEN_VERSIONS.map((v) => (
                  <option key={v} value={v}>
                    Política de crédito {v}
                  </option>
                ))}
                <option value="">Sem gabarito: só a busca</option>
              </select>
            </label>
            {!golden && <label className="mt-1.5 flex items-center gap-1.5 text-2xs text-slate-600">
              <input
                type="checkbox"
                checked={measureAnswers}
                onChange={(e) => setMeasureAnswers(e.target.checked)}
                className="h-3.5 w-3.5 accent-blue-600"
              />
              Medir também a fidelidade das respostas (≈ 1 min a mais)
            </label>}
            <div className="mt-1">
              <QuotaNote state={quota?.evals} />
            </div>
          </div>
        </header>

        {running && (
          <div className="mt-3">
            <div className="flex justify-between text-2xs text-slate-600">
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
          <p className="mt-3 flex items-center gap-1.5 rounded-md bg-rose-50 px-3 py-2 text-2xs text-rose-800">
            <XCircle className="h-3.5 w-3.5" /> {failedRun.label} falhou: {failedRun.error}
          </p>
        )}
        {error && <p className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-2xs text-rose-800">{error}</p>}

        {!candidate || !now ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-4 text-center text-2xs text-slate-500">
            Ainda não há rodadas concluídas. Rode a primeira para ter a linha de base.
          </p>
        ) : (
          <>
            {showRecorded && (
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-2xs leading-relaxed text-slate-600">
                Estas são as três rodadas da simulação, com as respostas que os modelos deram. Quando eu rodar a primeira aqui no site,
                ela toma o lugar destas.
              </p>
            )}
            {/* Quais rodadas comparar */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-2xs">
              {[
                { color: BASELINE_COLOR, title: 'Anterior', run: baseline, set: setBaselineId },
                { color: CANDIDATE_COLOR, title: 'Nova', run: candidate, set: setCandidateId },
              ].map(({ color, title, run, set }, i) => (
                <React.Fragment key={title}>
                  {i === 1 && <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
                  <label className="flex min-w-0 max-w-full items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />
                    <span className="shrink-0 font-medium text-slate-700">{title}</span>
                    <select
                      value={run?.id ?? ''}
                      onChange={(e) => set(e.target.value)}
                      className="min-w-0 max-w-[16rem] truncate bg-transparent text-slate-900 focus:outline-none"
                    >
                      {!run && <option value="">Nenhuma</option>}
                      {done.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label} · {when(r.started_at)}
                        </option>
                      ))}
                    </select>
                  </label>
                </React.Fragment>
              ))}
            </div>

            {/* Números da rodada nova */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Kpi
                label="Respostas certas"
                help="batem com o gabarito"
                value={score ? `${score.right}/${score.total}` : 'não medidas'}
                before={scoreBefore ? `${scoreBefore.right}/${scoreBefore.total}` : null}
                delta={score && scoreBefore ? rate(score) - rate(scoreBefore) : null}
                format={(d) => `${Math.round(d * 100)} p.p.`}
                bad={Boolean(score && scoreBefore && rate(score) < rate(scoreBefore))}
              />
              <Kpi
                label="Acerto da busca"
                help="trecho certo entre os 3 primeiros"
                value={pct(now.stages.reranked.hitAt3)}
                before={before ? pct(before.stages.reranked.hitAt3) : null}
                delta={before ? now.stages.reranked.hitAt3 - before.stages.reranked.hitAt3 : null}
                format={(d) => `${Math.round(d * 100)} p.p.`}
              />
              <Kpi
                label="MRR"
                help="1/posição do trecho certo"
                value={now.stages.reranked.mrr.toFixed(2)}
                before={before ? before.stages.reranked.mrr.toFixed(2) : null}
                delta={before ? now.stages.reranked.mrr - before.stages.reranked.mrr : null}
                format={(d) => d.toFixed(2)}
              />
              <Kpi
                label="Fidelidade"
                help="afirmações com apoio nos trechos"
                value={answersNow ? pct(answersNow.faithfulness) : 'não medida'}
                before={answersBefore ? pct(answersBefore.faithfulness) : null}
                delta={answersNow && answersBefore ? answersNow.faithfulness - answersBefore.faithfulness : null}
                format={(d) => `${Math.round(d * 100)} p.p.`}
              />
              <Kpi
                label="Vazamentos de acesso"
                help="trecho restrito entregue"
                value={`${now.access.leaks}/${now.access.restrictedCases}`}
                before={before ? `${before.access.leaks}/${before.access.restrictedCases}` : null}
                delta={before ? now.access.leaks - before.access.leaks : null}
                format={(d) => String(d)}
                lowerIsBetter
                bad={now.access.leaks > 0}
              />
              <Kpi
                label="Regressões"
                help="a busca achava e deixou de achar"
                value={baseline ? String(regressions) : '—'}
                before={null}
                delta={null}
                format={String}
                bad={regressions > 0}
              />
            </div>

            {verdict && (
              <p className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${verdict.tone}`} role="status">
                <verdict.Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {verdict.text}
              </p>
            )}
          </>
        )}
      </section>

      {candidate && goldenRun && (
        <GoldenResults
          run={candidate}
          results={candidateResults}
          previous={baselineByQuestion}
          owner={Boolean(quota?.owner) && !showRecorded}
          recorded={showRecorded}
          onReviewed={markReviewed}
        />
      )}

      {/* 8.5 Onde mudou */}
      {candidate && now && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-2xs font-semibold text-blue-700">8.5</p>
                <h2 className="text-sm font-semibold text-slate-900">Por etapa da pipeline</h2>
                <p className="mt-0.5 text-2xs text-slate-500">{metricInfo.help}.</p>
              </div>
              <div className="flex shrink-0 rounded-md border border-slate-200 p-0.5" role="group" aria-label="Métrica">
                {METRICS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMetric(m.id)}
                    aria-pressed={metric === m.id}
                    className={`rounded px-2 py-0.5 font-mono text-2xs ${metric === m.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </header>
            <StageBars baseline={baseline} candidate={candidate} metric={metric} />
            {done.length > 1 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-2xs font-medium text-slate-700">
                  Histórico de {metricInfo.label} depois do reranking ({done.length} rodadas)
                </p>
                <HistoryChart runs={[...done].reverse()} metric={metric} highlight={[candidate.id, baseline?.id ?? '']} />
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="font-mono text-2xs font-semibold text-blue-700">8.6</p>
            <h2 className="text-sm font-semibold text-slate-900">Respostas e o que mudou</h2>
            <AnswerSummary baseline={baseline} candidate={candidate} />
            <div className="mt-4 border-t border-slate-100 pt-3 text-2xs">
              <p className="font-medium text-slate-700">O que mudou entre as rodadas</p>
              {!baseline ? (
                <p className="mt-1 text-slate-500">Sem rodada anterior para comparar.</p>
              ) : changes.length ? (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
                  {changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-slate-500">Mesmo código, documentos e parâmetros: a diferença, se houver, vem só dos modelos.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* 8.7 Por pergunta */}
      {candidate && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setShowResults((v) => !v)}
            aria-expanded={showResults}
            className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left"
          >
            <span>
              <span className="font-mono text-2xs font-semibold text-blue-700">8.7 </span>
              <span className="text-sm font-semibold text-slate-900">A busca em cada pergunta</span>
              {candidateResults && (
                <span className="ml-2 text-2xs text-slate-500">
                  {hits}/{relevantResults.length} acertos
                  {regressions > 0 ? ` · ${regressions} regressão(ões)` : ''} · rodada “{candidate.label}”
                </span>
              )}
            </span>
            {showResults ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
          </button>
          {showResults && (
            <div className="border-t border-slate-100 px-5 pb-5 pt-3">
              <p className="mb-2 text-2xs text-slate-500">
                Posição do trecho certo em cada etapa. Acerto é o trecho entre os {HIT_CUTOFF} primeiros depois do reranking,
                que é o que vai para o prompt.
              </p>
              {!candidateResults ? (
                <p className="text-2xs text-slate-500">Carregando…</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left text-2xs">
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
                            <p className="text-3xs text-slate-500">Perfil {r.access_profile}</p>
                          </td>
                          <td className="whitespace-nowrap py-1.5 pr-2">
                            {r.answer?.graded?.outOfScope ? '—' : <CaseVerdict result={r} previous={baselineByQuestion.get(r.question)} />}
                          </td>
                          {candidate.config.measureAnswers && (
                            <td className="whitespace-nowrap py-1.5 pr-2">
                              <AnswerCell answer={r.answer} />
                            </td>
                          )}
                          {r.answer?.graded?.outOfScope ? (
                            <td colSpan={4} className="py-1.5 pr-2 text-slate-500">
                              O documento não trata disso: não há trecho certo para achar
                            </td>
                          ) : r.kind === 'restricted' ? (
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
            </div>
          )}
        </section>
      )}

      {/* 8.8 Conjunto de avaliação */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowCases((v) => !v)}
          aria-expanded={showCases}
          className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left"
        >
          <span>
            <span className="font-mono text-2xs font-semibold text-blue-700">8.8 </span>
            <span className="text-sm font-semibold text-slate-900">Casos só de busca</span>
            <span className="ml-2 text-2xs text-slate-500">
              {cases.filter((c) => c.kind === 'relevant').length} tem que achar ·{' '}
              {cases.filter((c) => c.kind === 'restricted').length} não pode ver · cadastre perguntas sobre um documento novo
            </span>
          </span>
          {showCases ? <ChevronDown className="h-4 w-4 text-slate-500" /> : <ChevronRight className="h-4 w-4 text-slate-500" />}
        </button>
        {showCases && (
          <div className="space-y-3 border-t border-slate-100 px-5 pb-5 pt-3">
            <div className="grid grid-cols-2 gap-2 text-2xs text-slate-600 md:grid-cols-4">
              {METRICS.map((m) => (
                <div key={m.id} className="rounded-lg bg-slate-50 p-2">
                  <span className="font-mono font-semibold text-slate-800">{m.label}</span>: {m.help}
                </div>
              ))}
            </div>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-2xs">
              {cases.map((c) => (
                <li key={c.id} className="flex items-start gap-3 px-3 py-2">
                  <span
                    className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-3xs font-medium ${
                      c.kind === 'restricted' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {c.kind === 'restricted' ? 'Não pode ver' : 'Tem que achar'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-900">{c.question}</p>
                    <p className="text-slate-500">
                      Perfil {c.access_profile} · evidência: <q className="font-mono text-3xs">{c.expected_evidence}</q>
                    </p>
                  </div>
                  {!c.is_sample && (
                    <button type="button" onClick={() => removeCase(c)} aria-label="Remover caso" className="text-slate-400 hover:text-rose-600">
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
                Adicionar caso
              </button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
};
