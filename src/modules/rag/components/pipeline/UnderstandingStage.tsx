import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DatabaseZap, ExternalLink, GitBranch, LoaderCircle, MessageCircleQuestion, Play, RefreshCw, Route, ShieldCheck } from 'lucide-react';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import { ragApi, type GraphNode, type StoredAskRun } from '../../api/ragApi';
import { EXAMPLE_QUESTIONS, type Turn } from '../../data/exampleQuestions';
import { LIVE_START, liveStatus, type LiveAsk } from '../../engine/liveAsk';
import { NODE_LABEL, VERDICT_TEXT, dateTime, shortModel } from './askRunLabels';
import { fromLive, fromResult, fromStored, type RunView } from './askRunView';
import { QuestionTrail } from './QuestionTrail';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';

const REPO = 'https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main';

// ---------------------------------------------------------------------------
// Desenho do grafo
// ---------------------------------------------------------------------------

type Box = { x: number; y: number; sub: string };
const W = 128;
const H = 50;
const TOP = 104;
/** Posição da coluna: a distância deixa espaço para o rótulo da seta. */
const col = (i: number) => 8 + 174 * i;
const BOXES: Record<GraphNode, Box> = {
  entrada: { x: col(0), y: TOP, sub: 'guardrails' },
  analisar: { x: col(1), y: TOP, sub: 'Haiku' },
  esclarecer: { x: col(2), y: 8, sub: 'pergunta de volta' },
  cache: { x: col(2), y: TOP, sub: 'já respondida?' },
  fila: { x: col(3), y: TOP, sub: 'espera a vez' },
  buscar: { x: col(4), y: TOP, sub: 'híbrida + rerank' },
  responder: { x: col(5), y: TOP, sub: 'Haiku ou Opus' },
  verificar: { x: col(6), y: TOP, sub: 'Haiku' },
};
const END_X = col(7);
const MID = TOP + H / 2;
const BOTTOM = TOP + H;
const FLOOR = 240;
const center = (i: number) => col(i) + W / 2;
const between = (i: number) => `M${col(i) + W} ${MID} H${col(i + 1)}`;
const toEnd = (i: number) => `M${center(i)} ${BOTTOM} V${FLOOR} H${END_X + 18} V${MID + 16}`;

/** Cada aresta do grafo: o caminho em SVG e onde fica o rótulo. */
const EDGES: { key: string; d: string; /** Caminho até o fim, quando percorrido. */ dOn?: string; label?: string; lx?: number; ly?: number }[] = [
  { key: 'entrada>analisar', d: between(0) },
  { key: 'analisar>cache', d: between(1), label: 'clara', lx: col(2) - 41, ly: MID - 7 },
  { key: 'analisar>esclarecer', d: `M${center(1)} ${TOP} V${8 + H / 2} H${col(2)}`, label: 'ambígua', lx: center(1) + 7, ly: 54 },
  { key: 'esclarecer>fim', d: `M${col(2) + W} ${8 + H / 2} H${END_X + 18} V${MID - 16}` },
  { key: 'cache>fila', d: between(2), label: 'nova', lx: col(3) - 41, ly: MID - 7 },
  { key: 'fila>buscar', d: between(3) },
  { key: 'buscar>responder', d: between(4) },
  { key: 'responder>verificar', d: between(5) },
  { key: 'verificar>fim', d: `M${col(6) + W} ${MID} H${END_X + 2}` },
  {
    key: 'verificar>responder',
    d: `M${center(6)} ${BOTTOM} V192 H${center(5)} V${BOTTOM}`,
    label: 'reprovou no Haiku: tenta no Opus',
    lx: center(5) + 4,
    ly: 211,
  },
  { key: 'entrada>fim', d: toEnd(0), label: 'bloqueada', lx: center(0) + 7, ly: FLOOR - 8 },
  { key: 'cache>fim', d: `M${center(2)} ${BOTTOM} V${FLOOR}`, dOn: toEnd(2), label: 'já respondida', lx: center(2) + 7, ly: 190 },
  { key: 'buscar>fim', d: `M${center(4)} ${BOTTOM} V${FLOOR}`, dOn: toEnd(4), label: 'sem trechos', lx: center(4) + 7, ly: 190 },
];

const GraphDiagram: React.FC<{ run: RunView | null }> = ({ run }) => {
  const visitedEdges = new Set(run?.steps.map((s) => `${s.node}>${s.next}`) ?? []);
  const visitedNodes = new Set(run?.steps.map((s) => s.node) ?? []);
  const reachedEnd = run?.steps.some((s) => s.next === 'fim') ?? false;
  return (
    <svg viewBox="0 0 1262 252" className="h-auto w-full min-w-[1000px]" role="img" aria-label="Grafo da pergunta no LangGraph">
      <defs>
        <marker id="arr-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#1d4ed8" />
        </marker>
        <marker id="arr-off" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#94a3b8" />
        </marker>
      </defs>
      {EDGES.map((e) => {
        const on = visitedEdges.has(e.key);
        return (
          <g key={e.key}>
            <path
              d={on && e.dOn ? e.dOn : e.d}
              fill="none"
              stroke={on ? '#1d4ed8' : '#cbd5e1'}
              strokeWidth={on ? 2.25 : 1.5}
              strokeDasharray={on ? undefined : '5 4'}
              markerEnd={`url(#${on ? 'arr-on' : 'arr-off'})`}
            />
            {e.label && (
              <text x={e.lx} y={e.ly} fontSize="14" fill={on ? '#1d4ed8' : '#64748b'} fontWeight={on ? 600 : 400}>
                {e.label}
              </text>
            )}
          </g>
        );
      })}
      {(Object.keys(BOXES) as GraphNode[]).map((n) => {
        const b = BOXES[n];
        const on = visitedNodes.has(n);
        const step = run?.steps.filter((s) => s.node === n) ?? [];
        const model = step.map((s) => shortModel(s.model)).filter(Boolean);
        return (
          <g key={n}>
            <rect
              x={b.x}
              y={b.y}
              width={W}
              height={H}
              rx="8"
              fill={on ? '#eff6ff' : '#ffffff'}
              stroke={on ? '#1d4ed8' : '#cbd5e1'}
              strokeWidth={on ? 2 : 1.25}
            />
            <text x={b.x + W / 2} y={b.y + 21} textAnchor="middle" fontSize="16" fontWeight="600" fill={on ? '#1e3a8a' : '#334155'}>
              {NODE_LABEL[n]}
              {step.length > 1 ? ` ×${step.length}` : ''}
            </text>
            <text x={b.x + W / 2} y={b.y + 39} textAnchor="middle" fontSize="14" fill={on ? '#1d4ed8' : '#64748b'}>
              {on && model.length ? [...new Set(model)].join(' → ') : b.sub}
            </text>
          </g>
        );
      })}
      <circle cx={END_X + 18} cy={MID} r="16" fill={reachedEnd ? '#1d4ed8' : '#f1f5f9'} stroke={reachedEnd ? '#1d4ed8' : '#cbd5e1'} />
      <text x={END_X + 18} y={MID + 4} textAnchor="middle" fontSize="13" fontWeight="600" fill={reachedEnd ? '#fff' : '#64748b'}>
        fim
      </text>
    </svg>
  );
};

// ---------------------------------------------------------------------------
// A etapa
// ---------------------------------------------------------------------------

const GRAPH_CODE = `const askGraph = new StateGraph(AskState)
  .addNode('entrada', entrada)       // injeção de prompt, dados pessoais, há documentos?
  .addNode('analisar', analisar)     // Haiku: ambígua? reescreve, classifica a complexidade
  .addNode('esclarecer', esclarecer) // devolve uma pergunta em vez de buscar
  .addNode('consultarCache', cache)  // já respondida? entrega a resposta verificada
  .addNode('fila', fila)             // espera uma vaga: só algumas por vez daqui em diante
  .addNode('buscar', buscar)         // busca híbrida + rerank com a pergunta reescrita
  .addNode('responder', responder)   // simples → Haiku · complexa ou 2ª tentativa → Opus
  .addNode('verificar', verificar)   // citações + fidelidade (segundo Claude)
  .addEdge(START, 'entrada')
  .addConditionalEdges('entrada', stopIfDone('analisar'), ['analisar', END])
  .addConditionalEdges('analisar', (s) => (s.analysis?.ambiguous ? 'esclarecer' : 'consultarCache'))
  .addEdge('esclarecer', END)
  .addConditionalEdges('consultarCache', stopIfDone('fila'), ['fila', END])
  .addEdge('fila', 'buscar')
  .addConditionalEdges('buscar', stopIfDone('responder'), ['responder', END])
  .addEdge('responder', 'verificar')
  // reprovou com o modelo menor? volta para responder, agora com o maior
  .addConditionalEdges('verificar', stopIfDone('responder'), ['responder', END])
  .compile();`;

const RUNS_SQL = `SELECT created_at, access_profile, question, standalone_question,
       ambiguous, complexity, reason, answer_model, attempts,
       verdict, path, total_ms, cache
  FROM rag.ask_runs
 ORDER BY created_at DESC
 LIMIT 15;`;

interface UnderstandingStageProps {
  ready: boolean;
  claudeReady: boolean;
  userProfile: AccessProfile;
  onChangeUserProfile: (profile: AccessProfile) => void;
  onUsage?: () => void;
  /** Abre a Busca híbrida com a pergunta como ela sai daqui. */
  onOpenSearch: (question: string, profile: AccessProfile) => void;
}

/**
 * Etapa 3: antes de buscar, um grafo do LangGraph entende a pergunta. Desambigua
 * com o histórico, reescreve, vê se já foi respondida (cache semântico), escolhe o modelo pela complexidade e, se a resposta
 * do modelo menor for reprovada, volta e tenta com o maior.
 */
export const UnderstandingStage: React.FC<UnderstandingStageProps> = ({
  ready,
  claudeReady,
  userProfile,
  onChangeUserProfile,
  onUsage,
  onOpenSearch,
}) => {
  /** O exemplo na tela; null quando é uma pergunta escrita ou uma da lista de gravadas. */
  const [exampleId, setExampleId] = useState<string | null>(EXAMPLE_QUESTIONS[0].id);
  const example = EXAMPLE_QUESTIONS.find((e) => e.id === exampleId) ?? null;
  /** A última vez que cada exemplo rodou, pelo rastro gravado no banco. */
  const [exampleRuns, setExampleRuns] = useState<Record<string, RunView>>({});
  /** A pergunta feita agora ou escolhida na lista; sem ela, vale a gravada do exemplo. */
  const [picked, setPicked] = useState<RunView | null>(null);
  const selected = picked ?? (exampleId ? exampleRuns[exampleId] ?? null : null);

  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<LiveAsk | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Respondendo a pergunta original, para a do exemplo ter o que reaproveitar. */
  const [priming, setPriming] = useState(false);
  const [runs, setRuns] = useState<StoredAskRun[]>([]);
  const [graph, setGraph] = useState<{ mermaid: string; smallModel: string; largeModel: string } | null>(null);
  const trailRef = useRef<HTMLDivElement>(null);

  const loadRuns = useCallback(() => ragApi.askRuns().then(setRuns), []);

  useEffect(() => {
    if (!ready) return;
    loadRuns().catch(() => undefined);
    ragApi.graph().then(setGraph).catch(() => undefined);
    for (const e of EXAMPLE_QUESTIONS) {
      ragApi
        .askRunsOf(e.question, e.profile)
        .then((list) => {
          const run = list.find(e.shows);
          // Uma execução feita nesta visita vale mais do que a que estava gravada.
          if (run) setExampleRuns((all) => ({ [e.id]: fromStored(run, e.history), ...all }));
        })
        .catch(() => undefined);
    }
  }, [ready, loadRuns]);

  const run = async (q: string, profile: AccessProfile, turns: Turn[], id: string | null, useCache = true) => {
    if (!q.trim()) return;
    const before = { picked, exampleId };
    setExampleId(id);
    setBusy(true);
    setError(null);
    const show = (now: LiveAsk) => {
      setLive(now);
      setPicked(fromLive(now, q, profile, turns));
    };
    show(LIVE_START);
    try {
      const original = EXAMPLE_QUESTIONS.find((e) => e.id === id)?.original;
      if (original && useCache) {
        setPriming(true);
        await ragApi.ask({ question: original, accessProfile: profile, source: 'entendimento' }).finally(() => setPriming(false));
      }
      const result = fromResult(await ragApi.ask({ question: q, accessProfile: profile, history: turns, source: 'entendimento', useCache }, show), profile, turns);
      setPicked(result);
      if (id && result) setExampleRuns((all) => ({ ...all, [id]: result }));
      await loadRuns().catch(() => undefined);
    } catch (e) {
      setError((e as Error).message);
      setPicked(before.picked);
      setExampleId(before.exampleId);
    } finally {
      setBusy(false);
      setLive(null);
      onUsage?.();
    }
  };

  const disabled = !ready || !claudeReady || busy;
  const finished = selected?.verdict ? selected : null;

  return (
    <div className="space-y-5">
      {/* 3.1 Por que */}
      <StageSection
        step="3.1"
        title="Entender a pergunta antes de buscar"
        description={
          <>
            As pessoas perguntam de forma incompleta, repetem perguntas e às vezes tentam burlar as regras. Por isso, antes da busca,
            faço a pergunta passar por estas paradas. Orquestrei tudo com o{' '}
            <strong className="font-medium text-slate-700">LangGraph</strong>: cada parada decide para onde a pergunta vai depois.
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Conferir se é segura
            </div>
            <p className="mt-1 text-2xs leading-relaxed text-slate-600">
              Barro tentativa de mudar as regras do agente e escondo dados pessoais antes de mandar a pergunta a qualquer modelo.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <MessageCircleQuestion className="h-4 w-4 text-sky-600" /> Desambiguar
            </div>
            <p className="mt-1 text-2xs leading-relaxed text-slate-600">
              Uso a conversa para completar a pergunta. Se nem assim dá para entender, pergunto de volta em vez de buscar no escuro.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <DatabaseZap className="h-4 w-4 text-violet-600" /> Olhar o cache
            </div>
            <p className="mt-1 text-2xs leading-relaxed text-slate-600">
              Se já respondi a mesma pergunta, mesmo com outras palavras, entrego a resposta pronta e não pago de novo.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Route className="h-4 w-4 text-blue-600" /> Escolher o modelo
            </div>
            <p className="mt-1 text-2xs leading-relaxed text-slate-600">
              Um fato direto vai para o modelo menor, mais rápido e barato. Comparar ou calcular vai para o maior.
            </p>
          </div>
        </div>
      </StageSection>

      {/* 3.2 O caminho */}
      <StageSection
        step="3.2"
        title="O caminho da pergunta até a busca"
        description="Separei quatro perguntas sobre a política de crédito (Taxas e Garantias). Cada uma toma um caminho diferente. Escolha uma e veja o que faço com ela, parada por parada."
      >
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Perguntas de exemplo">
          {EXAMPLE_QUESTIONS.map((e) => (
            <button
              key={e.id}
              type="button"
              aria-pressed={exampleId === e.id}
              disabled={busy}
              onClick={() => {
                setExampleId(e.id);
                setPicked(null);
                setError(null);
              }}
              className={`rounded-lg border p-3 text-left disabled:opacity-60 ${
                exampleId === e.id ? 'border-blue-700 bg-blue-50/60' : 'border-slate-200 bg-white hover:border-blue-300'
              }`}
            >
              <span className="flex flex-wrap items-center justify-between gap-1 text-2xs">
                <span className="font-medium text-blue-800">{e.label}</span>
                <span className="text-slate-600">{e.ends}</span>
              </span>
              <span className="mt-1 block text-xs font-medium text-slate-900">“{e.question}”</span>
            </button>
          ))}
        </div>

        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium text-blue-800">Escrever outra pergunta</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(question, userProfile, [], null);
            }}
            className="mt-2 flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={500}
              placeholder="Faça uma pergunta sobre os documentos marcados para consulta…"
              aria-label="Pergunta"
              className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <select
              value={userProfile}
              onChange={(e) => onChangeUserProfile(e.target.value as AccessProfile)}
              aria-label="Perfil de acesso"
              className="rounded-md border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {ACCESS_PROFILES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={disabled || !question.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              Perguntar
            </button>
          </form>
        </details>

        {!ready && <p className="mt-2 text-2xs text-amber-700">Configure o banco e a Cohere para rodar as perguntas.</p>}
        {ready && !claudeReady && <p className="mt-2 text-2xs text-amber-700">Configure a chave da Anthropic para rodar as perguntas.</p>}

        <div ref={trailRef} className="mt-4 scroll-mt-4 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:p-4">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-xs leading-relaxed text-slate-700">
              {example ? example.why : 'O caminho que esta pergunta fez.'}
              {finished?.createdAt && <span className="block text-2xs text-slate-500">Rodou em {dateTime(finished.createdAt)}</span>}
            </p>
            {example && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => void run(example.question, example.profile, example.history ?? [], example.id)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                {busy ? 'Rodando…' : 'Rodar agora'}
              </button>
            )}
          </div>
          {error && <p className="mb-3 rounded-md bg-rose-50 px-3 py-2 text-2xs text-rose-800">{error}</p>}

          {selected ? (
            <QuestionTrail run={selected} onOpenSearch={(r) => onOpenSearch(r.analysis?.standaloneQuestion ?? r.question, r.accessProfile)} />
          ) : (
            example && (
              <>
                <QuestionTrail
                  run={fromLive(LIVE_START, example.question, example.profile, example.history ?? [])}
                  onOpenSearch={() => undefined}
                />
                <p className="mt-2 text-center text-2xs text-slate-600">Esta ainda não rodou. Clique em “Rodar agora” para ver o caminho.</p>
              </>
            )
          )}

          {priming && <p className="mt-2 text-center text-2xs text-slate-600">Primeiro respondo a pergunta original, para já ter uma resposta guardada.</p>}
          {live && !priming && (
            <p role="status" className="mt-2 flex items-center justify-center gap-1.5 text-2xs text-slate-600">
              <LoaderCircle className="h-3.5 w-3.5 animate-spin text-blue-700 motion-reduce:animate-none" aria-hidden="true" />
              {live.steps.some((s) => s.node === 'fila') ? 'A pergunta já chegou à busca. O resto do fluxo segue rodando.' : liveStatus(live)}
            </p>
          )}
          {finished?.cache?.status === 'hit' && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => void run(finished.question, finished.accessProfile, finished.history, exampleId, false)}
              className="mx-auto mt-3 flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Rodar sem o cache, para ver a pergunta seguir até a busca
            </button>
          )}
        </div>

        <h3 className="mt-5 text-xs font-semibold text-slate-900">O mesmo caminho no fluxo completo</h3>
        <p className="mt-0.5 text-2xs text-slate-600">
          Em azul, por onde esta pergunta passou. Tracejado, os outros caminhos possíveis. Depois de Buscar, cada parte tem a sua etapa na pipeline.
        </p>
        <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <GraphDiagram run={selected} />
        </div>
      </StageSection>

      {/* 3.3 Rastro */}
      <StageSection
        step="3.3"
        title="Por que gravo cada pergunta"
        description="Quando uma resposta sai errada, só o texto dela não me diz o que aconteceu. Por isso gravo o caminho de cada pergunta feita aqui, no chat ou na TAI, já com os dados pessoais escondidos."
        aside={
          <button
            type="button"
            onClick={() => void loadRuns()}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs text-slate-600 hover:bg-slate-100"
          >
            <RefreshCw className="h-3 w-3" /> Atualizar
          </button>
        }
      >
        <ul className="mb-4 grid gap-3 text-2xs leading-relaxed text-slate-600 sm:grid-cols-3">
          <li>
            <span className="block text-xs font-semibold text-slate-900">Achar onde errou</span>
            Vejo se entendi mal a pergunta, se peguei a resposta errada do cache, se não achei o trecho ou se o modelo errou. Cada caso se corrige
            num lugar diferente.
          </li>
          <li>
            <span className="block text-xs font-semibold text-slate-900">Saber quanto custa</span>
            Comparo o tempo e o custo de cada parada, e confiro se o cache e o modelo menor estão mesmo economizando.
          </li>
          <li>
            <span className="block text-xs font-semibold text-slate-900">Melhorar com perguntas reais</span>
            Uma pergunta que deu errado pode virar um caso de teste na etapa Evals, para o mesmo erro não voltar.
          </li>
        </ul>
        <h3 className="mb-1.5 text-xs font-semibold text-slate-900">Últimas perguntas gravadas</h3>
        <p className="mb-2 text-2xs text-slate-600">Clique em uma para ver o caminho que ela fez.</p>
        {runs.length === 0 ? (
          <p className="text-2xs text-slate-500">Nada gravado ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {runs.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setExampleId(null);
                    setPicked(fromStored(r));
                    trailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className={`flex w-full flex-col gap-1 px-3 py-2 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-3 ${
                    selected?.id === r.id ? 'bg-blue-50/60' : ''
                  }`}
                >
                  <span className="shrink-0 font-mono text-3xs text-slate-400">{dateTime(r.createdAt)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-slate-800">{r.question}</span>
                  <span className="flex shrink-0 flex-wrap items-center gap-1">
                    {r.complexity && !r.ambiguous && (
                      <span className="rounded bg-slate-100 px-1.5 py-px text-3xs text-slate-600">{r.complexity}</span>
                    )}
                    {r.cache?.status === 'hit' && (
                      <span className="rounded bg-violet-50 px-1.5 py-px text-3xs text-violet-800">do cache</span>
                    )}
                    {r.answerModel && r.cache?.status !== 'hit' && (
                      <span className="rounded bg-slate-100 px-1.5 py-px text-3xs text-slate-600">
                        {shortModel(r.answerModel)}
                        {r.attempts > 1 ? ' ×2' : ''}
                      </span>
                    )}
                    <span className={`rounded-full px-1.5 py-px text-3xs ring-1 ${VERDICT_TEXT[r.verdict].tone}`}>
                      {VERDICT_TEXT[r.verdict].label}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-3">
          <summary className="cursor-pointer text-2xs text-slate-600 hover:text-slate-900">Ver no banco</summary>
          <div className="mt-2">
            <SqlSnippet title="Últimas perguntas gravadas" sql={RUNS_SQL} />
          </div>
        </details>
      </StageSection>

      {/* 3.4 Como foi orquestrado */}
      <StageSection
        step="3.4"
        title="Como implementei a orquestração com o LangGraph"
        description={
          <>
            O estado da pergunta (análise, trechos, rascunho, tentativas e o rastro) passa de nó em nó; cada nó devolve só o que
            mudou. Deixei as decisões nas arestas condicionais, em vez de espalhá-las em <code>if</code>s dentro da rota.
            {graph && (
              <>
                {' '}
                Modelo menor: <code>{graph.smallModel}</code>; maior: <code>{graph.largeModel}</code>.
              </>
            )}
          </>
        }
        aside={
          <a
            href={`${REPO}/server/rag/askGraph.ts`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-2xs text-slate-600 hover:text-slate-900"
          >
            server/rag/askGraph.ts <ExternalLink className="h-3 w-3" />
          </a>
        }
      >
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-2xs leading-relaxed text-slate-100">{GRAPH_CODE}</pre>
        {graph && (
          <details className="mt-3">
            <summary className="flex cursor-pointer items-center gap-1 text-2xs text-slate-600 hover:text-slate-900">
              <GitBranch className="h-3.5 w-3.5" /> O grafo como o próprio LangGraph o descreve (Mermaid, gerado no servidor)
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-3xs leading-relaxed text-slate-700">
              {graph.mermaid}
            </pre>
          </details>
        )}
      </StageSection>
    </div>
  );
};
