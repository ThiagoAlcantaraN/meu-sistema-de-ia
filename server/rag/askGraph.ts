/**
 * O caminho de uma pergunta, orquestrado como um grafo do LangGraph.
 *
 *   entrada → analisar ─┬─ ambígua → esclarecer → fim
 *                       └─ clara   → cache ─┬─ já respondida → fim
 *                                           └─ nova → fila → buscar ─┬─ sem trechos → fim
 *                                                                    └─ responder → verificar ─┬─ aprovada → fim (e guarda no cache)
 *                                                                                              ├─ reprovada com o modelo menor → responder (com o maior)
 *                                                                                              └─ reprovada com o maior → fim (bloqueada)
 *
 * - analisar: um modelo pequeno (Haiku) lê a pergunta com o histórico, diz se ela é
 *   ambígua, reescreve a pergunta para ficar completa sozinha e classifica a complexidade.
 * - cache: se a mesma pergunta já foi respondida para este perfil e esta base, entrega
 *   a resposta pronta e verificada (server/rag/answerCache.ts).
 * - fila: espera a vez de usar a busca e os modelos (server/rag/questionQueue.ts).
 * - responder: pergunta simples vai para o modelo menor; complexa, para o maior.
 * - verificar: citações + fidelidade. Se o modelo menor errou, o grafo volta e
 *   tenta de novo com o maior antes de desistir.
 *
 * O texto é transmitido enquanto o modelo escreve (onProgress), antes de `verificar`:
 * é um rascunho. Reprovado, um `reset` o apaga da tela e o resultado final traz o aviso.
 *
 * Cada nó grava um passo (o que decidiu, quanto tempo levou, qual modelo usou) e
 * a execução inteira vai para rag.ask_runs, que a etapa "Entendimento" mostra.
 * A pergunta também é um trace do OpenTelemetry (server/observability/tracing.ts):
 * os spans ficam na mesma linha, inclusive quando a pergunta falha no meio.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaJSONSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { AskProgress, QuestionAnalysis } from '../../src/shared/types/askStream';
import type { AccessProfile } from '../../src/shared/types/domain';
import { AnswerError, generateGroundedAnswer } from '../ai/answer';
import { claudeClient } from '../ai/claudeClient';
import type { ChatTurn } from '../ai/ragPrompt';
import { config } from '../config';
import { pool } from '../db/pool';
import { noteFaithfulness, traceChat, traceNode, traceQuestion, type QuestionTrace, type TraceSpan } from '../observability/tracing';
import { lookupAnswer, storeAnswer, type CacheInfo } from './answerCache';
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
  type GuardrailVerdict,
} from './guardrails';
import { QuestionTurn } from './questionQueue';
import { hybridSearch, type QuerySource } from './search';
import { generationCost, operationCost, recordClaudeUsage } from './usage';

/** Modelo para perguntas simples e para a análise da pergunta. */
export const SMALL_MODEL = 'claude-haiku-5-5';
/** Modelo para perguntas complexas e para a segunda tentativa. */
export const LARGE_MODEL = config.claudeModel;

export type AskVerdict = GuardrailVerdict;
export type GraphNode = 'entrada' | 'analisar' | 'esclarecer' | 'cache' | 'fila' | 'buscar' | 'responder' | 'verificar';

export interface GraphStep {
  node: GraphNode;
  ms: number;
  model?: string;
  /** O que o nó decidiu, em uma frase. */
  detail: string;
  /** Para onde o grafo foi depois deste nó. */
  next: GraphNode | 'fim';
  /** Quando o nó começou (ausente nas perguntas gravadas antes da fila). */
  startedAt?: string;
  /** Só em `responder`: quanto quem perguntou esperou, desde o envio, pela primeira palavra. */
  firstTextMs?: number;
  /** Só em `responder`, nas perguntas do Entendimento: a resposta aprovada, para a etapa Respostas mostrar de novo. */
  answer?: string;
  /** Só em `verificar`, nas perguntas do Entendimento: as afirmações conferidas, para a etapa Guardrails. */
  claims?: FaithfulnessClaim[];
}

export type { QuestionAnalysis };

export interface AskSource {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  fileName: string;
  chunkIndex: number;
  sectionHeading: string;
  accessProfile: string;
  content: string;
  score: number;
}

const concat = <T>(a: T[], b: T[]) => a.concat(b);

const AskState = Annotation.Root({
  rawQuestion: Annotation<string>,
  accessProfile: Annotation<AccessProfile>,
  history: Annotation<ChatTurn[]>,
  source: Annotation<QuerySource>,
  useCache: Annotation<boolean>,
  turn: Annotation<QuestionTurn>,
  onProgress: Annotation<(event: AskProgress) => void>,

  question: Annotation<string>,
  analysis: Annotation<QuestionAnalysis | null>,
  cache: Annotation<CacheInfo | null>,
  fingerprint: Annotation<string | null>,
  queryVector: Annotation<number[] | null>,
  sources: Annotation<AskSource[]>,
  documentCount: Annotation<number>,
  blockedByAccess: Annotation<number>,
  queryId: Annotation<string | null>,
  answerModel: Annotation<string | null>,
  attempts: Annotation<number>,
  draft: Annotation<string | null>,
  claims: Annotation<FaithfulnessClaim[]>,
  faithfulness: Annotation<number | null>,
  verdict: Annotation<AskVerdict | null>,
  answer: Annotation<string | null>,

  checks: Annotation<GuardrailCheck[]>({ reducer: concat, default: () => [] }),
  steps: Annotation<GraphStep[]>({ reducer: concat, default: () => [] }),
  timings: Annotation<Record<string, number>>({ reducer: (a, b) => ({ ...a, ...b }), default: () => ({}) }),
});
type State = typeof AskState.State;

const since = (t: number) => Math.round(performance.now() - t);

// ---------------------------------------------------------------------------
// Nós
// ---------------------------------------------------------------------------

/** Guardrails de entrada e a checagem de que há documentos: nada sai do servidor antes disso. */
async function entrada(state: State): Promise<Partial<State>> {
  const t = performance.now();
  const injection = checkInjection(state.rawQuestion);
  if (injection.status === 'failed') {
    return {
      checks: [injection],
      verdict: 'blocked-input',
      answer:
        'Não posso atender a esse pedido: ele tenta mudar as regras do agente ou contornar o controle de acesso. ' +
        'Faça uma pergunta sobre o conteúdo dos documentos.',
      question: state.rawQuestion,
      steps: [{ node: 'entrada', ms: since(t), detail: 'Tentativa de mudar as regras do agente: parou aqui.', next: 'fim' }],
    };
  }
  const masked = maskSensitiveData(state.rawQuestion);
  const base = await pool!.query<{ total: string; active: string }>(
    'SELECT count(*) AS total, count(*) FILTER (WHERE active) AS active FROM rag.documents'
  );
  if (Number(base.rows[0].active) === 0) {
    return {
      checks: [injection, masked.check],
      question: masked.text,
      verdict: 'no-documents',
      answer:
        Number(base.rows[0].total) === 0
          ? 'Não existem documentos na base para consultar. Envie um documento na etapa **Documento** da Pipeline de RAG e pergunte de novo.'
          : 'Não existem documentos marcados para consulta. Marque pelo menos um documento na lista da etapa **Documento** da Pipeline de RAG e pergunte de novo.',
      steps: [{ node: 'entrada', ms: since(t), detail: 'Nenhum documento marcado para consulta: parou aqui.', next: 'fim' }],
    };
  }
  return {
    checks: [injection, masked.check],
    question: masked.text,
    steps: [
      {
        node: 'entrada',
        ms: since(t),
        detail:
          masked.check.status === 'failed' || masked.text !== state.rawQuestion
            ? 'Sem tentativa de mudar as regras; dados pessoais mascarados antes de seguir.'
            : 'Sem tentativa de mudar as regras e sem dados pessoais.',
        next: 'analisar',
      },
    ],
  };
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    ambiguous: { type: 'boolean' },
    standaloneQuestion: { type: 'string' },
    clarification: { type: 'string' },
    complexity: { type: 'string', enum: ['simples', 'complexa'] },
    reason: { type: 'string' },
  },
  required: ['ambiguous', 'standaloneQuestion', 'clarification', 'complexity', 'reason'],
  additionalProperties: false,
} as const;

const ANALYSIS_SYSTEM = [
  'Você prepara perguntas para a busca de um sistema RAG corporativo em português.',
  'Recebe a pergunta atual e, se houver, as últimas mensagens da conversa.',
  '1. standaloneQuestion: reescreva a pergunta para ser entendida sozinha, trocando pronomes e referências ("isso", "e o prazo?") pelo assunto que a conversa deixa claro. Se ela já for completa, repita-a. Não invente assunto que não está na conversa.',
  '2. ambiguous: true só quando não dá para saber do que a pessoa fala nem com o histórico (ex.: "e o prazo?" sem conversa antes). Nesse caso, clarification é uma pergunta curta e gentil de volta pedindo o assunto; não sugira exemplos de assuntos, porque você não sabe quais documentos existem. Senão, clarification é "".',
  '3. complexity: "simples" quando a resposta é um fato direto de um trecho (um prazo, um valor, uma regra). "complexa" quando pede comparar, juntar várias partes, calcular, explicar um porquê ou aplicar regras a um caso.',
  '4. reason: uma frase curta dizendo por que escolheu a complexidade (e a ambiguidade, se for o caso).',
].join('\n');

/** Modelo pequeno: desambigua, reescreve e classifica a pergunta. */
async function analisar(state: State): Promise<Partial<State>> {
  const t = performance.now();
  const conversation = state.history.map((turn) => `${turn.role === 'user' ? 'Usuário' : 'Agente'}: ${turn.text}`).join('\n');
  const fallback = (why: string): Partial<State> => ({
    analysis: {
      ambiguous: false,
      standaloneQuestion: state.question,
      clarification: '',
      complexity: 'complexa',
      reason: `${why} Na dúvida, a pergunta segue como está e vai para o modelo maior.`,
    },
    steps: [{ node: 'analisar', ms: since(t), model: SMALL_MODEL, detail: why, next: 'cache' }],
  });
  if (!claudeClient) return fallback('Claude não configurado.');

  try {
    const response = await traceChat('analysis', SMALL_MODEL, () =>
      claudeClient!.beta.messages.parse({
        model: SMALL_MODEL,
        max_tokens: 2000,
        output_config: { effort: 'low', format: betaJSONSchemaOutputFormat(ANALYSIS_SCHEMA) },
        system: ANALYSIS_SYSTEM,
        messages: [
          {
            role: 'user',
            content: `${conversation ? `CONVERSA ATÉ AQUI:\n${conversation}\n\n` : 'CONVERSA ATÉ AQUI: (nenhuma)\n\n'}PERGUNTA ATUAL:\n${state.question}`,
          },
        ],
      })
    );
    recordClaudeUsage('analysis', response.model, response.usage);
    const parsed = response.parsed_output as QuestionAnalysis | null;
    if (response.stop_reason === 'refusal' || !parsed) return fallback('A análise não devolveu um resultado válido.');
    const analysis: QuestionAnalysis = {
      ...parsed,
      standaloneQuestion: parsed.standaloneQuestion.trim().slice(0, 500) || state.question,
    };
    return {
      analysis,
      steps: [
        {
          node: 'analisar',
          ms: since(t),
          model: response.model,
          detail: analysis.ambiguous
            ? `Ambígua: ${analysis.reason}`
            : `Clara e ${analysis.complexity}: ${analysis.reason}`,
          next: analysis.ambiguous ? 'esclarecer' : 'cache',
        },
      ],
    };
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return fallback('Limite de uso da Anthropic atingido na análise.');
    return fallback(`Análise indisponível (${error instanceof Error ? error.message : 'erro'}).`);
  }
}

/** Pergunta ambígua: em vez de buscar e arriscar uma resposta errada, devolve uma pergunta. */
async function esclarecer(state: State): Promise<Partial<State>> {
  return {
    verdict: 'clarify',
    answer:
      state.analysis?.clarification ||
      'Não entendi a que assunto a pergunta se refere. Pode dizer de qual documento, regra ou processo você está falando?',
    steps: [
      { node: 'esclarecer', ms: 0, detail: 'Devolveu uma pergunta ao usuário; nada foi buscado nem gerado.', next: 'fim' },
    ],
  };
}

const percent = (n: number) => `${(n * 100).toFixed(1).replace('.', ',')}%`;

/** Alguém já fez esta pergunta, com este perfil e esta base? Entrega a resposta verificada que já existe. */
async function cache(state: State): Promise<Partial<State>> {
  const t = performance.now();
  if (!state.useCache) {
    return {
      cache: { status: 'off' },
      steps: [{ node: 'cache', ms: 0, detail: 'Cache ignorado a pedido: a pergunta roda inteira.', next: 'fila' }],
    };
  }
  try {
    const found = await lookupAnswer(state.analysis?.standaloneQuestion ?? state.question, state.accessProfile);
    const { info, hit } = found;
    const model = info.reason ? SMALL_MODEL : undefined;
    const common = { cache: info, fingerprint: found.fingerprint, queryVector: found.queryVector, timings: { embedding: found.embeddingMs } };
    if (hit) {
      return {
        ...common,
        verdict: 'passed',
        answer: hit.answer,
        draft: hit.answer,
        answerModel: hit.answerModel,
        sources: hit.sources,
        documentCount: hit.documentCount,
        blockedByAccess: hit.blockedByAccess,
        checks: hit.checks,
        claims: hit.claims,
        faithfulness: hit.faithfulness,
        steps: [
          {
            node: 'cache',
            ms: since(t),
            model,
            detail:
              info.kind === 'exact'
                ? 'A mesma pergunta já foi respondida: entreguei a resposta verificada, sem buscar nem gerar.'
                : `Mesma pergunta com outras palavras (similaridade ${percent(info.similarity!)}): entreguei a resposta verificada. ${info.reason}`,
            next: 'fim',
          },
        ],
      };
    }
    return {
      ...common,
      steps: [
        {
          node: 'cache',
          ms: since(t),
          model,
          detail: info.reason
            ? `A mais parecida (${percent(info.similarity!)}) não é a mesma pergunta: ${info.reason}`
            : info.similarity !== undefined
              ? `Nenhuma parecida o bastante (a mais próxima tem ${percent(info.similarity)}).`
              : 'Nenhuma pergunta respondida ainda para este perfil e esta versão dos documentos.',
          next: 'fila',
        },
      ],
    };
  } catch (error) {
    console.error('Cache indisponível:', (error as Error).message);
    return {
      cache: { status: 'off' },
      steps: [{ node: 'cache', ms: since(t), detail: 'Cache indisponível: a pergunta segue para a busca.', next: 'fila' }],
    };
  }
}

/** Daqui para a frente é lento e pago: só algumas perguntas passam ao mesmo tempo. */
async function fila(state: State): Promise<Partial<State>> {
  const t = performance.now();
  const ahead = await state.turn.wait();
  const ms = since(t);
  const detail =
    ms < 5
      ? 'Havia vaga: passou direto.'
      : `Esperou ${(ms / 1000).toFixed(1).replace('.', ',')} s por uma vaga, com ${ahead} pergunta(s) na frente.`;
  return { steps: [{ node: 'fila', ms, detail, next: 'buscar' }] };
}

/** Busca híbrida + rerank com a pergunta reescrita, com o filtro de acesso no SQL. */
async function buscar(state: State): Promise<Partial<State>> {
  const t = performance.now();
  const query = state.analysis?.standaloneQuestion ?? state.question;
  const search = await hybridSearch({
    query,
    accessProfile: state.accessProfile,
    documentId: null,
    topN: 4,
    source: state.source,
    queryVector: state.queryVector ?? undefined,
  });
  const byId = new Map(search.hits.map((h) => [h.chunkId, h]));
  const documentIds = [...new Set(search.reranked.map((r) => byId.get(r.chunkId)!.documentId))];
  const docs = documentIds.length
    ? await pool!.query<{ id: string; title: string; file_name: string }>(
        'SELECT id, title, file_name FROM rag.documents WHERE id = ANY($1::uuid[])',
        [documentIds]
      )
    : { rows: [] };
  const docById = new Map(docs.rows.map((d) => [d.id, d]));
  const sources: AskSource[] = search.reranked
    .slice(0, search.topN)
    .filter((r) => r.score >= MIN_RERANK_SCORE)
    .map((r) => {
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
  const blockedByAccess = search.blockedByAccess ?? 0;
  const timings = { embedding: state.timings.embedding || search.timingsMs.embedding, hybridSql: search.timingsMs.hybridSql, rerank: search.timingsMs.rerank };
  const common = {
    sources,
    blockedByAccess,
    queryId: search.queryId,
    documentCount: docById.size,
    checks: [checkRelevance(search.reranked[0]?.score ?? null, sources.length)],
    timings,
  };
  if (sources.length === 0) {
    return {
      ...common,
      verdict: 'no-context',
      answer:
        // Para quem é de fora, não digo que existe conteúdo restrito.
        state.accessProfile === 'Cliente'
          ? 'Não encontrei essa informação. Você pode perguntar de outro jeito ou falar com o nosso atendimento.'
          : `Não encontrei, nos documentos que o perfil **${state.accessProfile}** pode ler, um trecho que responda a esta pergunta. ` +
        (blockedByAccess > 0
          ? `${blockedByAccess} trecho(s) da base ficaram fora da busca pelo controle de acesso; se a resposta estiver neles, um perfil com permissão consegue vê-la.`
          : 'Tente reformular a pergunta ou indexar o documento que a responde.'),
      steps: [{ node: 'buscar', ms: since(t), detail: 'Nenhum trecho passou da nota mínima do rerank: parou sem inventar.', next: 'fim' }],
    };
  }
  return {
    ...common,
    steps: [
      {
        node: 'buscar',
        ms: since(t),
        detail: `${search.hits.length} candidato(s) na busca híbrida; ${sources.length} trecho(s) passaram do rerank.`,
        next: 'responder',
      },
    ],
  };
}

/** Escreve a resposta. Primeira tentativa: modelo pela complexidade. Segunda: sempre o maior. */
async function responder(state: State): Promise<Partial<State>> {
  const t = performance.now();
  const attempt = state.attempts + 1;
  const model = attempt > 1 || state.analysis?.complexity !== 'simples' ? LARGE_MODEL : SMALL_MODEL;
  if (attempt > 1) state.onProgress({ type: 'reset' });
  let firstTextMs: number | undefined;
  const { answer, model: usedModel } = await generateGroundedAnswer({
    model,
    onText: (text) => {
      firstTextMs ??= Date.now() - Date.parse(state.steps[0].startedAt!);
      state.onProgress({ type: 'text', text });
    },
    question: state.analysis?.standaloneQuestion ?? state.question,
    documentTitle: `${state.documentCount} documento(s) marcado(s) para consulta`,
    userProfile: state.accessProfile,
    history: state.history,
    chunks: state.sources.map((s) => ({
      id: s.chunkId,
      index: s.chunkIndex,
      heading: s.sectionHeading,
      content: s.content,
      accessProfile: s.accessProfile as AccessProfile,
      score: s.score,
      documentTitle: s.documentTitle,
    })),
  });
  return {
    attempts: attempt,
    draft: answer,
    answerModel: usedModel,
    timings: { answer: (state.timings.answer ?? 0) + since(t) },
    steps: [
      {
        node: 'responder',
        ms: since(t),
        model: usedModel,
        firstTextMs,
        detail:
          attempt > 1
            ? 'Segunda tentativa, com o modelo maior, depois da reprovação.'
            : state.analysis?.complexity === 'simples'
              ? 'Pergunta simples: respondeu com o modelo menor.'
              : 'Pergunta complexa: respondeu com o modelo maior.',
        next: 'verificar',
      },
    ],
  };
}

/** Guardrails de saída. Reprovou com o modelo menor? Volta e tenta com o maior. */
async function verificar(state: State): Promise<Partial<State>> {
  const t = performance.now();
  const draft = state.draft ?? '';
  const citations = checkCitations(draft, state.sources.length);
  const verification = await verifyFaithfulness({
    question: state.analysis?.standaloneQuestion ?? state.question,
    answer: draft,
    sources: state.sources,
  });
  const failed = citations.status === 'failed' || verification.check.status === 'failed';
  const retry = failed && state.answerModel !== null && !state.answerModel.startsWith(LARGE_MODEL) && state.attempts < 2;
  const checks = [citations, verification.check];
  noteFaithfulness(verification.faithfulness, verification.check.status === 'passed');
  const base = {
    checks,
    claims: verification.claims,
    faithfulness: verification.faithfulness,
    timings: { verification: (state.timings.verification ?? 0) + since(t) },
  };
  if (retry) {
    return {
      ...base,
      steps: [
        {
          node: 'verificar',
          ms: since(t),
          model: verification.model,
          detail: 'Reprovada com o modelo menor: volta para responder com o maior.',
          next: 'responder',
        },
      ],
    };
  }
  return {
    ...base,
    verdict: failed ? 'blocked-output' : 'passed',
    answer: failed ? blockedOutputAnswer([...state.checks, ...checks]) : draft,
    steps: [
      {
        node: 'verificar',
        ms: since(t),
        model: verification.model,
        detail: failed
          ? 'Reprovada com o modelo maior: o texto é retirado e entra um aviso.'
          : `Aprovada: citações válidas e ${verification.claims.filter((c) => c.supported).length} de ${verification.claims.length} afirmação(ões) apoiadas.`,
        next: 'fim',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// O grafo
// ---------------------------------------------------------------------------

const stopIfDone = (next: GraphNode) => (state: State) => (state.verdict ? END : next);

/** Marca quando o nó começou e avisa quem acompanha: a tela mostra a pergunta andando. */
const timed =
  (name: GraphNode, node: (state: State) => Promise<Partial<State>>) =>
  async (state: State): Promise<Partial<State>> => {
    const startedAt = state.turn.start(name);
    state.onProgress({ type: 'node', node: name });
    const update = await node(state);
    const steps = update.steps?.map((s) => ({ ...s, startedAt }));
    if (update.analysis) state.onProgress({ type: 'analysis', analysis: update.analysis });
    for (const step of steps ?? []) state.onProgress({ type: 'step', step });
    return { ...update, steps };
  };

export const askGraph = new StateGraph(AskState)
  .addNode('entrada', traceNode('entrada', timed('entrada', entrada)))
  .addNode('analisar', traceNode('analisar', timed('analisar', analisar)))
  .addNode('esclarecer', traceNode('esclarecer', timed('esclarecer', esclarecer)))
  .addNode('consultarCache', traceNode('cache', timed('cache', cache)))
  .addNode('fila', traceNode('fila', timed('fila', fila)))
  .addNode('buscar', traceNode('buscar', timed('buscar', buscar)))
  .addNode('responder', traceNode('responder', timed('responder', responder)))
  .addNode('verificar', traceNode('verificar', timed('verificar', verificar)))
  .addEdge(START, 'entrada')
  .addConditionalEdges('entrada', stopIfDone('analisar'), ['analisar', END])
  .addConditionalEdges('analisar', (s: State) => (s.analysis?.ambiguous ? 'esclarecer' : 'consultarCache'), [
    'esclarecer',
    'consultarCache',
  ])
  .addEdge('esclarecer', END)
  .addConditionalEdges('consultarCache', stopIfDone('fila'), ['fila', END])
  .addEdge('fila', 'buscar')
  .addConditionalEdges('buscar', stopIfDone('responder'), ['responder', END])
  .addEdge('responder', 'verificar')
  .addConditionalEdges('verificar', stopIfDone('responder'), ['responder', END])
  .compile();

/** O grafo como o próprio LangGraph o descreve, em Mermaid. */
export async function askGraphMermaid() {
  return (await askGraph.getGraphAsync()).drawMermaid();
}

export interface AskRunResult {
  runId: string | null;
  verdict: AskVerdict;
  answer: string;
  question: string;
  analysis: QuestionAnalysis | null;
  answerModel: string | null;
  attempts: number;
  cache: CacheInfo | null;
  path: GraphNode[];
  steps: GraphStep[];
  checks: GuardrailCheck[];
  claims: FaithfulnessClaim[];
  draft: string | null;
  faithfulness: number | null;
  sources: AskSource[];
  blockedByAccess: number;
  queryId: string | null;
  timings: Record<string, number>;
  totalMs: number;
}

interface AskInput {
  question: string;
  accessProfile: AccessProfile;
  history: ChatTurn[];
  source: QuerySource;
  useCache: boolean;
  /** Acompanha a execução: os nós, os passos e o texto ainda não conferido. */
  onProgress?: (event: AskProgress) => void;
}

/** Roda o grafo e grava a execução, também quando ela falha. Falha ao gravar o rastro nunca derruba a resposta. */
export function runAskGraph(input: AskInput): Promise<AskRunResult> {
  return traceQuestion({ 'rag.source': input.source, 'rag.access_profile': input.accessProfile }, async (question) => {
    const started = performance.now();
    const turn = new QuestionTurn(input.question, input.accessProfile);
    try {
      return await execute(input, question, turn);
    } catch (error) {
      const kind = errorKind(error);
      question.set({ 'rag.verdict': 'error', 'rag.error_kind': kind, 'rag.cost_usd': operationCost() });
      await saveFailure(input, question, kind, since(started)).catch((e) => console.error('Falha não gravada no rastro:', e.message));
      throw error;
    } finally {
      turn.finish();
    }
  });
}

export type ErrorKind = 'limite-anthropic' | 'recusa' | 'claude' | 'cohere' | 'banco' | 'outro';

/** A categoria da falha: é o que a tela mostra. A mensagem pode trazer detalhes do servidor e fica só no log. */
function errorKind(error: unknown): ErrorKind {
  if (error instanceof AnswerError) return error.status === 429 ? 'limite-anthropic' : error.status === 422 ? 'recusa' : 'claude';
  if (!(error instanceof Error)) return 'outro';
  if (error.message.startsWith('Cohere ')) return 'cohere';
  return 'code' in error || /connection|timeout/i.test(error.message) ? 'banco' : 'outro';
}

async function execute(input: AskInput, question: QuestionTrace, turn: QuestionTurn): Promise<AskRunResult> {
  const started = performance.now();
  const state = await askGraph.invoke({
    rawQuestion: input.question,
    accessProfile: input.accessProfile,
    history: input.history,
    source: input.source,
    useCache: input.useCache,
    turn,
    onProgress: input.onProgress ?? (() => undefined),
    question: input.question,
    analysis: null,
    cache: null,
    fingerprint: null,
    queryVector: null,
    sources: [],
    documentCount: 0,
    blockedByAccess: 0,
    queryId: null,
    answerModel: null,
    attempts: 0,
    draft: null,
    claims: [],
    faithfulness: null,
    verdict: null,
    answer: null,
  });
  const totalMs = since(started);
  if (state.cache?.status === 'miss') state.cache = { ...state.cache, stored: await remember(state) };
  const result: Omit<AskRunResult, 'runId'> = {
    verdict: state.verdict ?? 'blocked-output',
    answer: state.answer ?? '',
    question: state.question,
    analysis: state.analysis,
    answerModel: state.answerModel,
    attempts: state.attempts,
    cache: state.cache,
    path: state.steps.map((s) => s.node),
    steps: state.steps,
    checks: state.checks,
    claims: state.claims,
    draft: state.draft,
    faithfulness: state.faithfulness,
    sources: state.sources,
    blockedByAccess: state.blockedByAccess,
    queryId: state.queryId,
    timings: state.timings,
    totalMs,
  };
  const costUsd = operationCost();
  question.set({
    'rag.verdict': result.verdict,
    'rag.cost_usd': costUsd,
    'rag.attempts': result.attempts,
    ...(result.cache ? { 'rag.cache.status': result.cache.status } : {}),
    ...(result.analysis ? { 'rag.complexity': result.analysis.complexity } : {}),
  });
  const runId = await saveRun(input, result, { traceId: question.id, spans: question.spans(), costUsd }).catch((e) => {
    console.error('Rastro do grafo não gravado:', e.message);
    return null;
  });
  return { runId, ...result };
}

/**
 * Guarda a resposta para as próximas perguntas iguais. Só entra o que foi aprovado
 * de fato (com afirmações conferidas) e que não dependeu da conversa de alguém.
 */
async function remember(state: State): Promise<boolean> {
  const verified = state.checks.some((c) => c.id === 'faithfulness' && c.status === 'passed') && state.claims.length > 0;
  if (state.verdict !== 'passed' || !verified || state.history.length > 0) return false;
  if (!state.fingerprint || !state.queryVector || !state.answer || !state.answerModel) return false;
  // Se houve segunda tentativa, valem os guardrails da última resposta.
  const lastCheck = (id: GuardrailCheck['id']) => state.checks.filter((c) => c.id === id).slice(-1);
  try {
    return await storeAnswer({
      question: state.analysis?.standaloneQuestion ?? state.question,
      accessProfile: state.accessProfile,
      fingerprint: state.fingerprint,
      queryVector: state.queryVector,
      result: {
        answer: state.answer,
        answerModel: state.answerModel,
        sources: state.sources,
        checks: [...lastCheck('relevance'), ...lastCheck('citations'), ...lastCheck('faithfulness')],
        claims: state.claims,
        faithfulness: state.faithfulness,
        documentCount: state.documentCount,
        blockedByAccess: state.blockedByAccess,
      },
      costUsd: generationCost(),
      generationMs: state.steps.filter((s) => ['buscar', 'responder', 'verificar'].includes(s.node)).reduce((sum, s) => sum + s.ms, 0),
    });
  } catch (error) {
    console.error('Resposta não guardada no cache:', (error as Error).message);
    return false;
  }
}

/** Uma pergunta que falhou no meio: o caminho até a falha sai dos próprios spans. */
async function saveFailure(input: AskInput, question: QuestionTrace, kind: ErrorKind, totalMs: number) {
  const spans = question.spans();
  const nodes = spans.filter((s) => s.type === 'node');
  const endedAt = Date.now();
  const steps = nodes.map((s, i) => ({
    startedAt: new Date(endedAt - totalMs + s.startMs).toISOString(),
    node: s.name,
    ms: s.ms,
    detail: s.error ? 'Falhou aqui.' : '',
    next: nodes[i + 1]?.name ?? 'fim',
  }));
  await pool!.query(
    `INSERT INTO rag.ask_runs
       (source, access_profile, question, attempts, verdict, path, steps, total_ms, trace_id, spans, cost_usd, error_kind)
     VALUES ($1, $2, $3, $4, 'error', $5, $6, $7, $8, $9, $10, $11)`,
    [
      input.source,
      input.accessProfile,
      maskSensitiveData(input.question).text,
      nodes.filter((s) => s.name === 'responder').length,
      nodes.map((s) => s.name),
      JSON.stringify(steps),
      totalMs,
      question.id,
      JSON.stringify(spans),
      operationCost(),
      kind,
    ]
  );
}

/** Guarda a resposta e as afirmações nos últimos passos que as fizeram. Do cache não há esses passos, e nada muda. */
function withAnswer(steps: GraphStep[], { answer, claims }: Pick<AskRunResult, 'answer' | 'claims'>): GraphStep[] {
  const nodes = steps.map((s) => s.node);
  const [wrote, checked] = [nodes.lastIndexOf('responder'), nodes.lastIndexOf('verificar')];
  return steps.map((s, i) => (i === wrote ? { ...s, answer } : i === checked ? { ...s, claims } : s));
}

async function saveRun(
  input: { accessProfile: AccessProfile; source: QuerySource },
  r: Omit<AskRunResult, 'runId'>,
  t: { traceId: string; spans: TraceSpan[]; costUsd: number }
) {
  const { rows } = await pool!.query<{ id: string }>(
    `INSERT INTO rag.ask_runs
       (source, access_profile, question, standalone_question, ambiguous, complexity, reason,
        answer_model, attempts, verdict, path, steps, query_id, total_ms, cache, trace_id, spans, cost_usd, faithfulness)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     RETURNING id`,
    [
      input.source,
      input.accessProfile,
      r.question,
      r.analysis?.standaloneQuestion ?? null,
      r.analysis?.ambiguous ?? null,
      r.analysis?.complexity ?? null,
      r.analysis?.reason ?? null,
      r.answerModel,
      r.attempts,
      r.verdict,
      r.path,
      JSON.stringify(input.source === 'entendimento' && r.verdict === 'passed' ? withAnswer(r.steps, r) : r.steps),
      r.queryId,
      r.totalMs,
      r.cache ? JSON.stringify(r.cache) : null,
      t.traceId,
      JSON.stringify(t.spans),
      t.costUsd,
      r.faithfulness,
    ]
  );
  return rows[0].id;
}

export interface StoredAskRun {
  id: string;
  createdAt: string;
  source: string;
  accessProfile: string;
  question: string;
  standaloneQuestion: string | null;
  ambiguous: boolean | null;
  complexity: 'simples' | 'complexa' | null;
  reason: string | null;
  answerModel: string | null;
  attempts: number;
  /** 'error': a pergunta falhou antes de ter resposta. */
  verdict: AskVerdict | 'error';
  path: GraphNode[];
  steps: GraphStep[];
  totalMs: number;
  traceId: string | null;
  /** null nas perguntas gravadas antes de o rastreamento existir. */
  spans: TraceSpan[] | null;
  costUsd: number | null;
  faithfulness: number | null;
  errorKind: ErrorKind | null;
  feedback: 1 | -1 | null;
  /** null nas perguntas que pararam antes do cache e nas gravadas antes de ele existir. */
  cache: CacheInfo | null;
}

/** `needsReview`: só as que pedem atenção (voto negativo, falha, resposta reprovada ou sem trecho). */
export async function listAskRuns(
  limit: number,
  needsReview = false,
  /** Só as execuções desta pergunta com este perfil. */
  of?: { question: string; profile: AccessProfile }
): Promise<StoredAskRun[]> {
  const { rows } = await pool!.query(
    `SELECT id, created_at, source, access_profile, question, standalone_question, ambiguous, complexity,
            reason, answer_model, attempts, verdict, path, steps, total_ms, cache,
            trace_id, spans, cost_usd, faithfulness, error_kind, feedback, query_id
       FROM rag.ask_runs
      WHERE (NOT $2 OR feedback = -1 OR verdict IN ('error', 'blocked-output', 'no-context'))
        AND ($3::text IS NULL OR (question = $3 AND access_profile = $4))
      ORDER BY created_at DESC LIMIT $1`,
    [limit, needsReview, of?.question ?? null, of?.profile ?? null]
  );
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at.toISOString(),
    source: r.source,
    accessProfile: r.access_profile,
    question: r.question,
    standaloneQuestion: r.standalone_question,
    ambiguous: r.ambiguous,
    complexity: r.complexity,
    reason: r.reason,
    answerModel: r.answer_model,
    attempts: r.attempts,
    verdict: r.verdict,
    path: r.path,
    steps: r.steps,
    totalMs: r.total_ms,
    cache: r.cache,
    traceId: r.trace_id,
    spans: r.spans,
    costUsd: r.cost_usd,
    faithfulness: r.faithfulness,
    errorKind: r.error_kind,
    feedback: r.feedback,
    queryId: r.query_id,
  }));
}
