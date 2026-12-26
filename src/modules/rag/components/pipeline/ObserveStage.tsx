import React, { useCallback, useEffect, useState } from 'react';
import { Check, CircleAlert, ExternalLink, RefreshCw } from 'lucide-react';
import type { AccessProfile } from '../../../../shared/types/domain';
import { ragApi, type AskMetrics, type ErrorKind, type GraphNode, type StoredAskRun } from '../../api/ragApi';
import { NODE_LABEL, VERDICT_TEXT, dateTime } from './askRunLabels';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';
import { TraceWaterfall, duration, usd } from './TraceWaterfall';

const REPO = 'https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main';
const PERIODS = [7, 30, 90] as const;

/** Os alvos do serviço. Abaixo de MIN_SAMPLE perguntas, o número aparece sem julgamento. */
const TARGETS = { p95Ms: 15_000, faithfulness: 0.85, errorRate: 0.02 };
const MIN_SAMPLE = 20;

const ERROR_TEXT: Record<ErrorKind, string> = {
  'limite-anthropic': 'limite de uso do Claude',
  recusa: 'o modelo recusou',
  claude: 'chamada ao Claude',
  cohere: 'chamada à Cohere',
  banco: 'banco de dados',
  outro: 'erro interno',
};

const NODES: GraphNode[] = ['entrada', 'analisar', 'esclarecer', 'cache', 'fila', 'buscar', 'responder', 'verificar'];

const TRACE_SQL = `SELECT r.question, r.verdict, r.total_ms, r.trace_id,
       s.name, s."startMs", s.ms, s.model, s."costUsd"
  FROM rag.ask_runs r
 CROSS JOIN jsonb_to_recordset(r.spans)
       AS s(name text, "startMs" int, ms int, model text, "costUsd" float8)
 WHERE r.id = (SELECT id FROM rag.ask_runs ORDER BY created_at DESC LIMIT 1)
 ORDER BY s."startMs";`;

const percent = (n: number, digits = 0) => `${(n * 100).toLocaleString('pt-BR', { maximumFractionDigits: digits })}%`;
const questions = (n: number) => `${n} ${n === 1 ? 'pergunta' : 'perguntas'}`;

interface Tile {
  label: string;
  value: string;
  note: string;
  target?: { text: string; met: boolean; sample: number };
}

function tilesOf(m: AskMetrics): Tile[] {
  const errorRate = m.questions ? m.errors / m.questions : 0;
  const noContext = m.verdicts['no-context'] ?? 0;
  const votes = m.feedback.up + m.feedback.down;
  return [
    {
      label: 'Latência p95',
      value: m.latency.p95 === null ? '—' : duration(m.latency.p95),
      note: m.latency.p50 === null ? 'nenhuma respondida' : `metade responde em até ${duration(m.latency.p50)}`,
      target: { text: `até ${TARGETS.p95Ms / 1000} s`, met: (m.latency.p95 ?? 0) <= TARGETS.p95Ms, sample: m.latency.sample },
    },
    {
      label: 'Fidelidade média',
      value: m.faithfulness.avg === null ? '—' : percent(m.faithfulness.avg, 1),
      note: `${m.faithfulness.sample} ${m.faithfulness.sample === 1 ? 'resposta conferida' : 'respostas conferidas'}`,
      target: {
        text: `pelo menos ${percent(TARGETS.faithfulness)}`,
        met: (m.faithfulness.avg ?? 0) >= TARGETS.faithfulness,
        sample: m.faithfulness.sample,
      },
    },
    {
      label: 'Falhas',
      value: percent(errorRate, 1),
      note: `${m.errors} de ${questions(m.questions)}`,
      target: { text: `até ${percent(TARGETS.errorRate)}`, met: errorRate <= TARGETS.errorRate, sample: m.questions },
    },
    {
      label: 'Custo por pergunta',
      value: m.cost.avgUsd === null ? '—' : usd(m.cost.avgUsd),
      note: `${usd(m.cost.totalUsd)} em ${questions(m.cost.sample)}`,
    },
    {
      label: 'Respondidas pelo cache',
      value: m.cache.lookups ? percent(m.cache.hits / m.cache.lookups) : '—',
      note: `${m.cache.hits} de ${m.cache.lookups} consultas ao cache`,
    },
    {
      label: 'Segunda tentativa',
      value: m.answers.generated ? percent(m.answers.secondAttempts / m.answers.generated) : '—',
      note: `${m.answers.secondAttempts} de ${m.answers.generated} respostas geradas`,
    },
    {
      label: 'Sem trecho relevante',
      value: percent(noContext / m.questions),
      note: `${noContext} de ${questions(m.questions)}`,
    },
    {
      label: 'Votos',
      value: votes ? `${m.feedback.up} de ${votes}` : '—',
      note: votes ? 'disseram que a resposta ajudou' : 'ninguém votou ainda',
    },
  ];
}

const TargetLine: React.FC<{ target: NonNullable<Tile['target']> }> = ({ target }) => {
  const enough = target.sample >= MIN_SAMPLE;
  const tone = !enough ? 'text-slate-500' : target.met ? 'text-emerald-800' : 'text-rose-800';
  return (
    <dd className={`mt-1 flex items-center gap-1 text-[11px] ${tone}`}>
      {enough && (target.met ? <Check className="h-3 w-3" aria-hidden="true" /> : <CircleAlert className="h-3 w-3" aria-hidden="true" />)}
      Alvo: {target.text}
      {!enough ? ' (amostra pequena)' : target.met ? ' (atingido)' : ' (fora do alvo)'}
    </dd>
  );
};

type SaveState = { status: 'idle' | 'saving' | 'saved' } | { status: 'failed'; message: string };

/** Transforma uma pergunta que deu errado em caso dos Evals, para o erro não voltar sem ser notado. */
const EvalCaseForm: React.FC<{ run: StoredAskRun }> = ({ run }) => {
  const [evidence, setEvidence] = useState('');
  const [state, setState] = useState<SaveState>({ status: 'idle' });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState({ status: 'saving' });
    try {
      await ragApi.addEvalCase({
        question: run.standaloneQuestion ?? run.question,
        expectedEvidence: evidence.trim(),
        accessProfile: run.accessProfile as AccessProfile,
        kind: 'relevant',
      });
      setState({ status: 'saved' });
    } catch (error) {
      setState({ status: 'failed', message: (error as Error).message });
    }
  };

  if (state.status === 'saved') {
    return <p className="text-[11px] text-emerald-800">Virou um caso dos Evals e entra na próxima rodada.</p>;
  }
  return (
    <form className="flex flex-col gap-2 sm:flex-row" onSubmit={save}>
      <input
        type="text"
        value={evidence}
        onChange={(e) => setEvidence(e.target.value)}
        maxLength={300}
        aria-label="Trecho do documento que responde a pergunta"
        placeholder="Cole o trecho do documento que responde a pergunta"
        className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-[11px] focus:border-blue-600 focus:outline-none"
      />
      <button
        type="submit"
        disabled={evidence.trim().length < 4 || state.status === 'saving'}
        className="rounded-md bg-blue-700 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-40"
      >
        Criar caso
      </button>
      {state.status === 'failed' && <p className="text-[11px] text-rose-700 sm:self-center">{state.message}</p>}
    </form>
  );
};

const VerdictPill: React.FC<{ run: StoredAskRun }> = ({ run }) => (
  <span className={`shrink-0 rounded-full px-1.5 py-px text-[10px] ring-1 ${VERDICT_TEXT[run.verdict].tone}`}>
    {VERDICT_TEXT[run.verdict].label}
    {run.errorKind ? `: ${ERROR_TEXT[run.errorKind]}` : ''}
  </span>
);

/** Etapa 9: o que aconteceu com as perguntas de verdade, do indicador ao rastro de uma só. */
export const ObserveStage: React.FC<{ ready: boolean }> = ({ ready }) => {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [metrics, setMetrics] = useState<AskMetrics | null>(null);
  const [runs, setRuns] = useState<StoredAskRun[]>([]);
  const [review, setReview] = useState<StoredAskRun[]>([]);
  const [selected, setSelected] = useState<StoredAskRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [caseFor, setCaseFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [m, list, pending] = await Promise.all([ragApi.askMetrics(days), ragApi.askRuns(), ragApi.askRunsToReview()]);
      setMetrics(m);
      setRuns(list);
      setReview(pending);
      setSelected((current) => current ?? list[0] ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [days]);

  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  const openTrace = (run: StoredAskRun) => {
    setSelected(run);
    document.getElementById('rastro')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const stages = NODES.flatMap((node) => metrics?.stages.find((s) => s.node === node) ?? []);
  const slowest = Math.max(1, ...stages.map((s) => s.p95));

  return (
    <div className="space-y-5">
      <StageSection
        step="9.1"
        title="Como a pipeline se sai com perguntas reais"
        description="Os Evals medem a qualidade com perguntas que eu já conheço. Aqui acompanho o que acontece depois de publicar: cada pergunta do chat, da TAI ou destas telas entra na conta, inclusive as que falharam."
        aside={
          <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Período">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={days === p}
                onClick={() => setDays(p)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                  days === p ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {p} dias
              </button>
            ))}
            <button
              type="button"
              onClick={() => void load()}
              aria-label="Atualizar"
              title="Atualizar"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      >
        {!ready && <p className="text-[11px] text-amber-700">Configure o banco e a Cohere para ver os indicadores.</p>}
        {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">{error}</p>}
        {metrics && metrics.questions === 0 && (
          <p className="text-xs text-slate-600">
            Nenhuma pergunta nos últimos {metrics.days} dias. Pergunte algo no chat ou rode um exemplo na etapa Entendimento, e os
            indicadores aparecem aqui.
          </p>
        )}
        {metrics && metrics.questions > 0 && (
          <>
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {tilesOf(metrics).map((t) => (
                <div key={t.label} className="rounded-lg border border-slate-200 p-3">
                  <dt className="text-[11px] text-slate-500">{t.label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold text-slate-900">{t.value}</dd>
                  <dd className="text-[11px] text-slate-500">{t.note}</dd>
                  {t.target && <TargetLine target={t.target} />}
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              p95: 95% das perguntas respondem nesse tempo ou menos. Com menos de {MIN_SAMPLE} perguntas eu mostro o número, mas não digo
              se o alvo foi atingido, porque uma pergunta lenta muda tudo.
            </p>
          </>
        )}
      </StageSection>

      {stages.length > 0 && (
        <StageSection
          step="9.2"
          title="Onde o tempo vai"
          description="O tempo de cada nó do grafo. Metade das execuções termina dentro da parte escura (p50), e 95% até o fim da clara (p95)."
        >
          <ul className="space-y-2">
            {stages.map((s) => (
              <li
                key={s.node}
                className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 sm:grid-cols-[5rem_minmax(0,1fr)_15rem]"
              >
                <span className="text-[11px] font-medium text-slate-900">{NODE_LABEL[s.node]}</span>
                <span className="relative h-3 rounded-sm bg-slate-50" aria-hidden="true">
                  <span className="absolute inset-y-0 left-0 rounded-sm bg-blue-200" style={{ width: `${(s.p95 / slowest) * 100}%` }} />
                  <span className="absolute inset-y-0 left-0 rounded-sm bg-blue-700" style={{ width: `${(s.p50 / slowest) * 100}%` }} />
                </span>
                <span className="col-start-2 text-[11px] tabular-nums text-slate-600 sm:col-start-3">
                  p50 {duration(s.p50)} · p95 {duration(s.p95)} · {s.sample} {s.sample === 1 ? 'vez' : 'vezes'}
                </span>
              </li>
            ))}
          </ul>
        </StageSection>
      )}

      <div id="rastro" className="scroll-mt-4">
        <StageSection
          step="9.3"
          title="O rastro de uma pergunta"
          description="Quando um indicador piora, abro uma pergunta e vejo cada nó e cada chamada externa: a ordem, o tempo, os tokens, o custo e onde parou."
        >
          {runs.length === 0 ? (
            <p className="text-[11px] text-slate-500">Nenhuma pergunta gravada ainda.</p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-5">
              <ul className="max-h-96 min-w-0 divide-y divide-slate-100 self-start overflow-y-auto rounded-lg border border-slate-200 lg:col-span-2">
                {runs.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(r)}
                      aria-pressed={selected?.id === r.id}
                      className={`w-full px-3 py-2 text-left hover:bg-slate-50 ${selected?.id === r.id ? 'bg-blue-50/60' : ''}`}
                    >
                      <span className="block truncate text-xs text-slate-800">{r.question}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-500">
                        <span className="font-mono">{dateTime(r.createdAt)}</span>
                        <span>{duration(r.totalMs)}</span>
                        <VerdictPill run={r} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {selected && (
                <div className="min-w-0 lg:col-span-3">
                  <p className="text-xs font-medium text-slate-900">{selected.question}</p>
                  <p className="mb-3 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                    <VerdictPill run={selected} />
                    <span>{duration(selected.totalMs)}</span>
                    {selected.costUsd !== null && <span>{usd(selected.costUsd)}</span>}
                    {selected.faithfulness !== null && <span>fidelidade {percent(selected.faithfulness)}</span>}
                    {selected.feedback !== null && <span>{selected.feedback === 1 ? 'ajudou' : 'não ajudou'}</span>}
                  </p>
                  <TraceWaterfall run={selected} />
                  {selected.traceId && (
                    <p className="mt-2 break-all text-[10px] text-slate-500">
                      Trace ID: <span className="font-mono">{selected.traceId}</span>
                      {metrics?.exportsToAzure && ' (o mesmo no Azure Application Insights)'}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </StageSection>
      </div>

      <StageSection
        step="9.4"
        title="Para revisar"
        description="Voto negativo, falha, resposta reprovada ou pergunta sem trecho. Depois de entender o que houve, transformo a pergunta em um caso dos Evals, e a próxima rodada mostra se o problema voltou."
      >
        {review.length === 0 ? (
          <p className="text-[11px] text-slate-500">Nada para revisar.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {review.map((r) => (
              <li key={r.id} className="space-y-2 px-3 py-2">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                  <span className="min-w-0 flex-1 text-xs text-slate-800">{r.question}</span>
                  <span className="flex shrink-0 flex-wrap items-center gap-2">
                    {r.feedback === -1 && (
                      <span className="rounded-full bg-rose-50 px-1.5 py-px text-[10px] text-rose-800 ring-1 ring-rose-200">Não ajudou</span>
                    )}
                    <VerdictPill run={r} />
                    <button type="button" onClick={() => openTrace(r)} className="text-[11px] font-medium text-blue-700 hover:underline">
                      Ver o rastro
                    </button>
                    <button
                      type="button"
                      aria-expanded={caseFor === r.id}
                      onClick={() => setCaseFor((id) => (id === r.id ? null : r.id))}
                      className="text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      Virar caso de Eval
                    </button>
                  </span>
                </div>
                {caseFor === r.id && <EvalCaseForm run={r} />}
              </li>
            ))}
          </ul>
        )}
      </StageSection>

      <StageSection
        step="9.5"
        title="Como implementei"
        description="Usei o OpenTelemetry, o padrão aberto de rastreamento, com os nomes que ele define para IA generativa. Se eu trocar de ferramenta, troco o destino, não a instrumentação."
        aside={
          <a
            href={`${REPO}/server/observability/tracing.ts`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
          >
            server/observability/tracing.ts <ExternalLink className="h-3 w-3" />
          </a>
        }
      >
        <ul className="mb-4 grid gap-3 text-[11px] leading-relaxed text-slate-600 sm:grid-cols-3">
          <li className="rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-900">Uma medição, dois destinos</p>
            <p className="mt-1">
              Os mesmos spans vão para o Postgres, que alimenta esta tela, e para o Azure Application Insights, onde ficam ao lado dos dados
              do site.
            </p>
          </li>
          <li className="rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-900">Sem texto na telemetria</p>
            <p className="mt-1">
              Para o Azure vão tempos, modelos, tokens e custo. Pergunta, resposta e trechos ficam no banco, com os dados pessoais da
              pergunta mascarados.
            </p>
          </li>
          <li className="rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-900">Nunca atrapalha a resposta</p>
            <p className="mt-1">O envio é em lote e em segundo plano. Se o destino cair, a pergunta segue normalmente.</p>
          </li>
        </ul>
        <SqlSnippet title="Rastro da última pergunta" sql={TRACE_SQL} />
      </StageSection>
    </div>
  );
};
