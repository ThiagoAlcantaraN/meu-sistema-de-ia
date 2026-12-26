import React, { useCallback, useEffect, useState } from 'react';
import { DatabaseZap, ExternalLink, GitBranch, MessageCircleQuestion, Play, RefreshCw, Route, ShieldCheck } from 'lucide-react';
import { MarkdownRenderer } from '../../../../shared/components/MarkdownRenderer';
import { ACCESS_PROFILES } from '../../../../shared/rbac/accessControl';
import type { AccessProfile } from '../../../../shared/types/domain';
import {
  ragApi,
  type AskResult,
  type CacheInfo,
  type GraphNode,
  type GraphStep,
  type QuestionAnalysis,
  type RunVerdict,
  type StoredAskRun,
} from '../../api/ragApi';
import { LIVE_START, type LiveAsk } from '../../engine/liveAsk';
import { AnswerFeedback } from '../AnswerFeedback';
import { LiveAnswer } from '../LiveAnswer';
import { NODE_LABEL, VERDICT_TEXT, dateTime, shortModel } from './askRunLabels';
import { SqlSnippet } from './SqlSnippet';
import { StageSection } from './StageSection';

const REPO = 'https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/blob/main';

type Turn = { role: 'user' | 'assistant'; text: string };

/** Perguntas sobre os documentos de exemplo, uma para cada caminho do grafo. */
const EXAMPLES: { label: string; question: string; profile: AccessProfile; history?: Turn[]; hint: string }[] = [
  {
    label: 'Simples',
    question: 'Qual o tamanho alvo de um chunk?',
    profile: 'Engenharia',
    hint: 'Um fato direto: vai para o modelo menor.',
  },
  {
    label: 'Com outras palavras',
    question: 'Qual deve ser o tamanho de cada chunk?',
    profile: 'Engenharia',
    hint: 'A mesma pergunta da "Simples": rode as duas e a segunda volta do cache.',
  },
  {
    label: 'Complexa',
    question: 'Um chunk de 600 caracteres com overlap de 60 caracteres está dentro do padrão? Explique.',
    profile: 'Engenharia',
    hint: 'Aplicar regras a um caso: vai para o modelo maior.',
  },
  {
    label: 'Ambígua',
    question: 'E o prazo disso?',
    profile: 'Engenharia',
    hint: 'Sem conversa antes, não dá para saber do que se fala.',
  },
  {
    label: 'Com conversa',
    question: 'E o overlap?',
    profile: 'Engenharia',
    history: [
      { role: 'user', text: 'Qual o tamanho alvo de um chunk?' },
      { role: 'assistant', text: 'Entre 550 e 800 caracteres [Fonte 1].' },
    ],
    hint: 'A conversa resolve a referência: a pergunta é reescrita antes da busca.',
  },
];

/** A decisão do cache em uma frase. */
function cacheText(c: CacheInfo): string {
  if (c.status === 'off') return 'Não consultado nesta pergunta.';
  if (c.status === 'miss') return c.stored ? 'Pergunta nova: a resposta ficou guardada para as próximas.' : 'Pergunta nova: a resposta não foi guardada.';
  const kind = c.kind === 'exact' ? 'Mesmo texto' : `Mesmo sentido (similaridade ${c.similarity?.toLocaleString('pt-BR', { maximumFractionDigits: 3 })})`;
  const usd = c.savedUsd?.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
  return `${kind}. Evitou ${usd} e ${((c.savedMs ?? 0) / 1000).toFixed(1).replace('.', ',')} s de geração.`;
}

/** O que a tela mostra de uma execução, venha ela da pergunta feita agora ou do banco. */
interface RunView {
  id: string | null;
  createdAt: string | null;
  question: string;
  accessProfile: string;
  analysis: QuestionAnalysis | null;
  answerModel: string | null;
  attempts: number;
  /** null: ainda rodando. */
  verdict: RunVerdict | null;
  steps: GraphStep[];
  totalMs: number;
  cache: CacheInfo | null;
  answer?: string;
}

const fromStored = (r: StoredAskRun): RunView => ({
  id: r.id,
  createdAt: r.createdAt,
  question: r.question,
  accessProfile: r.accessProfile,
  analysis:
    r.complexity === null
      ? null
      : {
          ambiguous: Boolean(r.ambiguous),
          standaloneQuestion: r.standaloneQuestion ?? r.question,
          clarification: '',
          complexity: r.complexity,
          reason: r.reason ?? '',
        },
  answerModel: r.answerModel,
  attempts: r.attempts,
  verdict: r.verdict,
  steps: r.steps,
  totalMs: r.totalMs,
  cache: r.cache,
});

/** A pergunta em andamento: o desenho acende conforme os nós terminam. */
const fromLive = (live: LiveAsk, question: string, profile: AccessProfile): RunView => ({
  id: null,
  createdAt: null,
  question,
  accessProfile: profile,
  analysis: null,
  answerModel: null,
  attempts: 0,
  verdict: null,
  steps: live.steps as GraphStep[],
  totalMs: 0,
  cache: null,
});

const fromResult = (r: AskResult, profile: AccessProfile): RunView | null =>
  r.route
    ? {
        id: r.route.runId,
        createdAt: new Date().toISOString(),
        question: r.route.question,
        accessProfile: profile,
        analysis: r.route.analysis,
        answerModel: r.route.answerModel,
        attempts: r.route.attempts,
        verdict: r.guardrails.verdict,
        steps: r.route.steps,
        totalMs: r.timingsMs.total,
        cache: r.route.cache,
        answer: r.answer,
      }
    : null;

// ---------------------------------------------------------------------------
// Desenho do grafo
// ---------------------------------------------------------------------------

type Box = { x: number; y: number; sub: string };
const W = 104;
const H = 44;
const BOXES: Record<GraphNode, Box> = {
  entrada: { x: 8, y: 98, sub: 'guardrails' },
  analisar: { x: 148, y: 98, sub: 'Haiku' },
  esclarecer: { x: 288, y: 12, sub: 'pergunta de volta' },
  cache: { x: 288, y: 98, sub: 'já respondida?' },
  fila: { x: 428, y: 98, sub: 'espera a vez' },
  buscar: { x: 568, y: 98, sub: 'híbrida + rerank' },
  responder: { x: 708, y: 98, sub: 'Haiku ou Opus' },
  verificar: { x: 848, y: 98, sub: 'Haiku' },
};
const END_X = 992;
const MID = 98 + H / 2;

/** Cada aresta do grafo: o caminho em SVG e onde fica o rótulo. */
const EDGES: { key: string; d: string; /** Caminho até o fim, quando percorrido. */ dOn?: string; label?: string; lx?: number; ly?: number }[] = [
  { key: 'entrada>analisar', d: `M${8 + W} ${MID} H148` },
  { key: 'analisar>cache', d: `M${148 + W} ${MID} H288`, label: 'clara', lx: 254, ly: MID - 6 },
  { key: 'analisar>esclarecer', d: `M200 98 V${12 + H / 2} H288`, label: 'ambígua', lx: 206, ly: 52 },
  { key: 'esclarecer>fim', d: `M${288 + W} ${12 + H / 2} H${END_X + 18} V${MID - 14}` },
  { key: 'cache>fila', d: `M${288 + W} ${MID} H428`, label: 'nova', lx: 395, ly: MID - 6 },
  { key: 'fila>buscar', d: `M${428 + W} ${MID} H568` },
  { key: 'buscar>responder', d: `M${568 + W} ${MID} H708` },
  { key: 'responder>verificar', d: `M${708 + W} ${MID} H848` },
  { key: 'verificar>fim', d: `M${848 + W} ${MID} H${END_X + 4}` },
  {
    key: 'verificar>responder',
    d: `M900 ${98 + H} V176 H760 V${98 + H}`,
    label: 'reprovou no Haiku: tenta no Opus',
    lx: 766,
    ly: 192,
  },
  { key: 'entrada>fim', d: `M60 ${98 + H} V212 H${END_X + 18} V${MID + 14}`, label: 'bloqueada', lx: 66, ly: 206 },
  {
    key: 'cache>fim',
    d: `M340 ${98 + H} V212`,
    dOn: `M340 ${98 + H} V212 H${END_X + 18} V${MID + 14}`,
    label: 'já respondida',
    lx: 346,
    ly: 170,
  },
  {
    key: 'buscar>fim',
    d: `M620 ${98 + H} V212`,
    dOn: `M620 ${98 + H} V212 H${END_X + 18} V${MID + 14}`,
    label: 'sem trechos',
    lx: 626,
    ly: 170,
  },
];

const GraphDiagram: React.FC<{ run: RunView | null }> = ({ run }) => {
  const visitedEdges = new Set(run?.steps.map((s) => `${s.node}>${s.next}`) ?? []);
  const visitedNodes = new Set(run?.steps.map((s) => s.node) ?? []);
  const reachedEnd = run?.steps.some((s) => s.next === 'fim') ?? false;
  return (
    <svg viewBox="0 0 1040 224" className="h-auto w-full min-w-[720px]" role="img" aria-label="Grafo da pergunta no LangGraph">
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
              <text x={e.lx} y={e.ly} fontSize="10.5" fill={on ? '#1d4ed8' : '#64748b'} fontWeight={on ? 600 : 400}>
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
            <text x={b.x + W / 2} y={b.y + 19} textAnchor="middle" fontSize="12.5" fontWeight="600" fill={on ? '#1e3a8a' : '#334155'}>
              {NODE_LABEL[n]}
              {step.length > 1 ? ` ×${step.length}` : ''}
            </text>
            <text x={b.x + W / 2} y={b.y + 34} textAnchor="middle" fontSize="10" fill={on ? '#1d4ed8' : '#64748b'}>
              {on && model.length ? [...new Set(model)].join(' → ') : b.sub}
            </text>
          </g>
        );
      })}
      <circle cx={END_X + 18} cy={MID} r="14" fill={reachedEnd ? '#1d4ed8' : '#f1f5f9'} stroke={reachedEnd ? '#1d4ed8' : '#cbd5e1'} />
      <text x={END_X + 18} y={MID + 3.5} textAnchor="middle" fontSize="10" fontWeight="600" fill={reachedEnd ? '#fff' : '#64748b'}>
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
}) => {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<Turn[]>([]);
  const [skipCache, setSkipCache] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<LiveAsk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState<StoredAskRun[]>([]);
  const [selected, setSelected] = useState<RunView | null>(null);
  const [graph, setGraph] = useState<{ mermaid: string; smallModel: string; largeModel: string } | null>(null);

  const loadRuns = useCallback(async () => {
    const list = await ragApi.askRuns();
    setRuns(list);
    return list;
  }, []);

  useEffect(() => {
    if (!ready) return;
    loadRuns()
      .then((list) => setSelected((current) => current ?? (list[0] ? fromStored(list[0]) : null)))
      .catch(() => undefined);
    ragApi.graph().then(setGraph).catch(() => undefined);
  }, [ready, loadRuns]);

  const run = async (q: string, profile: AccessProfile, turns: Turn[]) => {
    if (!q.trim()) return;
    setBusy(true);
    setError(null);
    const before = selected;
    const show = (now: LiveAsk) => {
      setLive(now);
      setSelected(fromLive(now, q, profile));
    };
    show(LIVE_START);
    try {
      const result = await ragApi.ask({ question: q, accessProfile: profile, history: turns, source: 'entendimento', useCache: !skipCache }, show);
      setSelected(fromResult(result, profile));
      await loadRuns();
    } catch (e) {
      setError((e as Error).message);
      setSelected(before);
    } finally {
      setBusy(false);
      setLive(null);
      onUsage?.();
    }
  };

  const runExample = (example: (typeof EXAMPLES)[number]) => {
    onChangeUserProfile(example.profile);
    setQuestion(example.question);
    setHistory(example.history ?? []);
    void run(example.question, example.profile, example.history ?? []);
  };

  const disabled = !ready || !claudeReady || busy;
  const a = selected?.analysis;
  const rewritten = a && a.standaloneQuestion.trim() !== selected?.question.trim();

  return (
    <div className="space-y-5">
      {/* 3.1 Por que */}
      <StageSection
        step="3.1"
        title="Entender a pergunta antes de buscar"
        description={
          <>
            Entre a pergunta e a busca coloquei um grafo do <strong className="font-medium text-slate-700">LangGraph</strong>{' '}
            (a versão em TypeScript, @langchain/langgraph). Cada nó é uma função do servidor; as arestas condicionais decidem
            o próximo passo a partir do que o nó anterior descobriu.
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <MessageCircleQuestion className="h-4 w-4 text-sky-600" /> Desambiguar
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              “E o prazo disso?” vira uma pergunta completa usando a conversa. Se nem a conversa resolve, o agente pergunta de
              volta. <span className="font-medium text-slate-800">Reduz alucinação:</span> não busca nem responde no escuro.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <DatabaseZap className="h-4 w-4 text-violet-600" /> Reaproveitar
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              Se a mesma pergunta já foi respondida, mesmo com outras palavras, a resposta verificada volta do cache.{' '}
              <span className="font-medium text-slate-800">Reduz custo e tempo:</span> pula a busca, a geração e a verificação.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Route className="h-4 w-4 text-blue-600" /> Rotear o modelo
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              Fato direto vai para o Haiku; comparar, calcular ou aplicar regras vai para o Opus.{' '}
              <span className="font-medium text-slate-800">Reduz custo e tempo,</span> não alucinação: por isso gravo a decisão
              e mantenho a verificação valendo.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Tentar de novo
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              Se a resposta do Haiku for reprovada na verificação, o grafo volta e responde com o Opus antes de desistir.{' '}
              Assim <span className="font-medium text-slate-800">reduzo alucinação</span> sem pagar o modelo maior em toda pergunta.
            </p>
          </div>
        </div>
      </StageSection>

      {/* 3.2 O grafo */}
      <StageSection
        step="3.2"
        title="O grafo e o caminho da pergunta"
        description="Rode uma pergunta: o caminho que ela fez fica em azul. Liguei o chat e a TAI a este mesmo grafo."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(question, userProfile, history);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              setHistory([]);
            }}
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
            {busy ? 'Rodando…' : 'Rodar o grafo'}
          </button>
        </form>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Exemplos (documentos de exemplo):</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              disabled={disabled}
              title={ex.hint}
              onClick={() => runExample(ex)}
              className="rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-700 hover:border-blue-300 hover:bg-blue-50 disabled:opacity-40"
            >
              {ex.label}
            </button>
          ))}
        </div>
        <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
          <input type="checkbox" checked={skipCache} onChange={(e) => setSkipCache(e.target.checked)} className="h-3.5 w-3.5" />
          Ignorar o cache e rodar a pergunta inteira
        </label>
        {history.length > 0 && (
          <div className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <span className="font-medium text-slate-700">Conversa enviada junto:</span>{' '}
            {history.map((t, i) => (
              <span key={i}>
                {t.role === 'user' ? 'Usuário' : 'Agente'}: “{t.text}”{i < history.length - 1 ? ' · ' : ''}
              </span>
            ))}
          </div>
        )}
        {!ready && <p className="mt-2 text-[11px] text-amber-700">Configure o banco e a Cohere para rodar o grafo.</p>}
        {ready && !claudeReady && <p className="mt-2 text-[11px] text-amber-700">Configure a chave da Anthropic para rodar o grafo.</p>}
        {error && <p className="mt-2 rounded-md bg-rose-50 px-3 py-2 text-[11px] text-rose-800">{error}</p>}

        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <GraphDiagram run={selected} />
        </div>

        {live && selected?.verdict === null && (
          <div className="mt-4 rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800">
            <LiveAnswer live={live} />
          </div>
        )}
        {selected?.verdict === null ? null : selected ? (
          <div className="mt-4 grid gap-4 lg:grid-cols-5">
            <div className="space-y-3 lg:col-span-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${VERDICT_TEXT[selected.verdict].tone}`}>
                  {VERDICT_TEXT[selected.verdict].label}
                </span>
                <span className="text-[11px] text-slate-500">
                  {selected.createdAt ? dateTime(selected.createdAt) : ''} · {selected.accessProfile} ·{' '}
                  {(selected.totalMs / 1000).toFixed(1)} s
                </span>
              </div>
              <dl className="space-y-2 text-[11px]">
                <div>
                  <dt className="text-slate-500">Pergunta (com dados pessoais mascarados)</dt>
                  <dd className="text-slate-900">{selected.question}</dd>
                </div>
                {a && (
                  <>
                    <div>
                      <dt className="text-slate-500">Pergunta que foi para a busca</dt>
                      <dd className={rewritten ? 'font-medium text-blue-800' : 'text-slate-900'}>
                        {a.ambiguous ? '— (ambígua: não foi buscada)' : a.standaloneQuestion}
                        {rewritten && !a.ambiguous && <span className="ml-1 text-[10px] font-normal text-blue-600">reescrita</span>}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Decisão da análise</dt>
                      <dd className="text-slate-900">
                        {a.ambiguous ? 'Ambígua' : `Clara · ${a.complexity}`}
                        <span className="block text-slate-600">{a.reason}</span>
                      </dd>
                    </div>
                  </>
                )}
                <div>
                  <dt className="text-slate-500">
                    {selected.cache?.status === 'hit' ? 'Modelo que escreveu a resposta guardada' : 'Modelo que respondeu'}
                  </dt>
                  <dd className="text-slate-900">
                    {selected.answerModel ?? 'nenhum'}
                    {selected.attempts > 1 ? ` (${selected.attempts} tentativas)` : ''}
                  </dd>
                </div>
                {selected.cache && (
                  <div>
                    <dt className="text-slate-500">Cache</dt>
                    <dd className="text-slate-900">{cacheText(selected.cache)}</dd>
                    {selected.cache.matchedQuestion && (
                      <dd className="text-slate-600">
                        {selected.cache.status === 'hit' ? 'Pergunta original' : 'Mais parecida'}: “{selected.cache.matchedQuestion}”
                      </dd>
                    )}
                  </div>
                )}
              </dl>
              {selected.answer && (
                <div className="rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-800">
                  <MarkdownRenderer markdown={selected.answer} />
                  {selected.id && <AnswerFeedback runId={selected.id} />}
                </div>
              )}
            </div>

            <ol className="space-y-1.5 lg:col-span-3">
              {selected.steps.map((s, i) => (
                <li key={i} className="flex gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
                  <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-700 font-mono text-[10px] font-semibold text-white">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold text-slate-900">{NODE_LABEL[s.node]}</span>
                      {s.model && <span className="rounded bg-slate-100 px-1.5 py-px font-mono text-[10px] text-slate-600">{s.model}</span>}
                      <span className="font-mono text-[10px] text-slate-400">{s.ms} ms</span>
                      <span className="ml-auto text-[10px] text-slate-500">→ {s.next === 'fim' ? 'fim' : NODE_LABEL[s.next]}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{s.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="mt-3 text-[11px] text-slate-500">Nenhuma pergunta passou pelo grafo ainda. Rode um exemplo acima.</p>
        )}
      </StageSection>

      {/* 3.3 Rastro */}
      <StageSection
        step="3.3"
        title="Últimas perguntas no grafo"
        description="Gravo o caminho de cada pergunta (desta tela, do chat ou da TAI) em rag.ask_runs. Clique para ver o caminho no desenho acima."
        aside={
          <button
            type="button"
            onClick={() => void loadRuns()}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
          >
            <RefreshCw className="h-3 w-3" /> Atualizar
          </button>
        }
      >
        {runs.length === 0 ? (
          <p className="text-[11px] text-slate-500">Nada gravado ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {runs.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(fromStored(r));
                    window.scrollBy({ top: -420, behavior: 'smooth' });
                  }}
                  className={`flex w-full flex-col gap-1 px-3 py-2 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-3 ${
                    selected?.id === r.id ? 'bg-blue-50/60' : ''
                  }`}
                >
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">{dateTime(r.createdAt)}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-slate-800">{r.question}</span>
                  <span className="flex shrink-0 flex-wrap items-center gap-1">
                    {r.complexity && !r.ambiguous && (
                      <span className="rounded bg-slate-100 px-1.5 py-px text-[10px] text-slate-600">{r.complexity}</span>
                    )}
                    {r.cache?.status === 'hit' && (
                      <span className="rounded bg-violet-50 px-1.5 py-px text-[10px] text-violet-800">do cache</span>
                    )}
                    {r.answerModel && r.cache?.status !== 'hit' && (
                      <span className="rounded bg-slate-100 px-1.5 py-px text-[10px] text-slate-600">
                        {shortModel(r.answerModel)}
                        {r.attempts > 1 ? ' ×2' : ''}
                      </span>
                    )}
                    <span className={`rounded-full px-1.5 py-px text-[10px] ring-1 ${VERDICT_TEXT[r.verdict].tone}`}>
                      {VERDICT_TEXT[r.verdict].label}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-3">
          <summary className="cursor-pointer text-[11px] text-slate-600 hover:text-slate-900">Ver no banco</summary>
          <div className="mt-2">
            <SqlSnippet title="Últimas execuções do grafo" sql={RUNS_SQL} />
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
            className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900"
          >
            server/rag/askGraph.ts <ExternalLink className="h-3 w-3" />
          </a>
        }
      >
        <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">{GRAPH_CODE}</pre>
        {graph && (
          <details className="mt-3">
            <summary className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900">
              <GitBranch className="h-3.5 w-3.5" /> O grafo como o próprio LangGraph o descreve (Mermaid, gerado no servidor)
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[10.5px] leading-relaxed text-slate-700">
              {graph.mermaid}
            </pre>
          </details>
        )}
      </StageSection>
    </div>
  );
};
