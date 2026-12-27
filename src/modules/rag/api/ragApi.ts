import type { QuestionAnalysis } from '../../../shared/types/askStream';
/**
 * Cliente da API da pipeline de RAG (server/routes/rag.ts).
 * Tudo o que a tela mostra vem do banco (Postgres + pgvector) e da Cohere.
 */
import type { AccessProfile } from '../../../shared/types/domain';
import type { GoldenVersion } from '../data/goldenAnswers';
import { applyEvent, LIVE_START, readAskStream, type LiveAsk } from '../engine/liveAsk';
import type { CacheEntry, DocumentQueueState, QuestionQueueState } from '../../../shared/types/pipelineQueue';
import { studyToken } from '../../study/studyApi';

export interface RagStatus {
  database: 'ok' | 'not-configured' | 'error';
  databaseDetail?: string;
  cohere: boolean;
  claude: boolean;
  embeddingModel: string;
  embeddingDimensions: number;
  rerankModel: string;
  documents: number;
  /** Documentos marcados para consulta (chat, busca em todos e Evals). */
  activeDocuments: number;
  chunks: number;
  hybridSearchSql: string;
}

export type SourceType = 'md' | 'txt' | 'csv' | 'json' | 'pdf';

export interface DocumentSummary {
  id: string;
  title: string;
  file_name: string;
  source_type: SourceType;
  size_bytes: number;
  is_sample: boolean;
  created_at: string;
  chunk_size: number;
  chunk_overlap: number;
  default_access_profile: AccessProfile;
  embedding_model: string;
  /** Versão dentro do mesmo nome de arquivo (1, 2, 3...). */
  version: number;
  /** Entra na consulta do chat, da busca em todos e dos Evals. */
  active: boolean;
  chunk_count: number;
}

export interface DocumentDetail extends Omit<DocumentSummary, 'chunk_count'> {
  content_hash: string;
  raw_content: string;
  parsed_markdown: string;
  parsed_json: unknown;
  updated_at: string;
}

export interface StoredChunk {
  id: string;
  chunk_index: number;
  section_heading: string;
  access_profile: AccessProfile;
  content: string;
  overlap_chars: number;
  char_start: number;
  char_end: number;
  token_estimate: number;
  dimensions: number;
  /** Os primeiros números do vetor. */
  embedding_preview: number[];
}

export interface ChunkEmbedding {
  embedding: number[];
  neighbours: { id: string; chunk_index: number; section_heading: string; similarity: number }[];
}

export interface SearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  sectionHeading: string;
  accessProfile: string;
  content: string;
  lexical: { rank: number; score: number } | null;
  semantic: { rank: number; score: number } | null;
  rrfScore: number;
  fusedRank: number;
  /** Termos da pergunta que o chunk contém. Só nos candidatos do rerank. */
  matchedTerms?: string[];
}

export type QuerySource = 'pipeline' | 'chat' | 'guardrails' | 'entendimento' | 'respostas';

export interface SearchResult {
  queryId: string;
  createdAt: string;
  /** null nas consultas gravadas antes de o registro guardar a origem. */
  source: QuerySource | null;
  query: string;
  accessProfile: AccessProfile;
  terms: string[];
  tsquery: string;
  /** null em consultas gravadas antes de o registro guardar esses números. */
  blockedByAccess: number | null;
  searchable: number | null;
  hits: SearchHit[];
  /** Os candidatos reavaliados pelo rerank, na ordem nova; os topN primeiros vão para o prompt. */
  reranked: { chunkId: string; rank: number; previousRank: number; score: number }[];
  topN: number;
  /** Primeiros números do embedding da pergunta (null nas buscas antigas). */
  queryEmbeddingPreview: number[] | null;
  embeddingDimensions: number;
  embeddingModel: string;
  rerankModel: string;
  timingsMs: { embedding: number; hybridSql: number; rerank: number; total: number };
}

export type UsageStage = 'embed-documents' | 'embed-query' | 'analysis' | 'cache' | 'rerank' | 'answer' | 'verification';
export type UsageOperation = 'ingest' | 'search' | 'ask' | 'eval';

export interface CostSummary {
  byModel: {
    provider: string;
    model: string;
    stage: UsageStage;
    calls: number;
    inputTokens: number;
    outputTokens: number;
    searchUnits: number;
    costUsd: number;
  }[];
  byOperation: {
    operation: UsageOperation;
    operations: number;
    costUsd: number;
    baselineInputTokens: number;
    baselineOutputTokens: number;
    baselineUsd: number;
  }[];
  /** Quando os custos foram limpos pela última vez; a soma começa aí. */
  resetAt: string | null;
  /** Cache semântico: quantas perguntas consultou, quantas respondeu e o que evitou. */
  cache: { lookups: number; hits: number; exactHits: number; savedUsd: number; hitMs: number; missMs: number; entries: number };
  exchange: { rate: number; source: string; quotedAt: string | null; live: boolean; detail?: string };
  prices: { model: string; provider: string; unit: string; price: number }[];
  modelPrices: Record<
    string,
    { provider: 'Anthropic' | 'Cohere'; lines: { label: string; usd: number; per: string }[]; usageField: string; pricingUrl: string }
  >;
  pricesCheckedAt: string;
  baselineModel: string;
}

export interface QuerySummary {
  id: string;
  createdAt: string;
  /** null nas consultas gravadas antes de o registro guardar a origem. */
  source: QuerySource | null;
  query: string;
  accessProfile: AccessProfile;
  candidates: number;
}

export type EvalStage = 'lexical' | 'semantic' | 'hybrid' | 'reranked';

export interface StageMetrics {
  hitAt1: number;
  hitAt3: number;
  hitAt5: number;
  mrr: number;
}

export interface EvalRunMetrics {
  stages: Record<EvalStage, StageMetrics>;
  access: { restrictedCases: number; leaks: number };
  relevantCases: number;
  skippedCases: number;
  avgLatencyMs: { embedding: number; hybridSql: number; rerank: number };
  /** Só nas rodadas que medem a fidelidade das respostas. */
  answers?: AnswerMetrics;
}

export interface AnswerMetrics {
  evaluated: number;
  faithfulness: number;
  hallucinated: number;
  blocked: number;
  noContext: number;
  errors: number;
  avgAnswerMs: number;
  /** Só nas rodadas com gabarito: respostas que o juiz considerou certas. */
  correct?: number;
  graded?: number;
}

/** A resposta do agente ao lado do gabarito, com a nota do juiz e a da pessoa. */
export interface GradedAnswer {
  text: string;
  golden: string;
  judge: { correct: boolean | null; reason: string };
  human: boolean | null;
  /** O documento não trata do assunto: não há trecho certo para a busca achar. */
  outOfScope: boolean;
}

export interface CaseAnswer {
  verdict: 'passed' | 'blocked-output' | 'no-context' | 'error';
  claims: number;
  supported: number;
  faithfulness: number | null;
  citationsOk: boolean;
  answerMs: number;
  verificationMs: number;
  error?: string;
  graded?: GradedAnswer;
}

export interface EvalRunConfig {
  embeddingModel: string;
  embeddingDimensions: number;
  rerankModel: string;
  rrfK: number;
  candidatesPerSearch: number;
  rerankCandidates: number;
  documents: { file_name: string; chunk_size: number; chunk_overlap: number; embedding_model: string; chunks: number }[];
  evalCases: number;
  measureAnswers?: boolean;
  answerModel?: string | null;
  answerPrompt?: string;
  /** Qual gabarito a rodada usou (null = só os casos de busca). */
  golden?: GoldenVersion | null;
}

export interface EvalRun {
  id: string;
  label: string;
  status: 'running' | 'done' | 'failed';
  progress: number;
  total: number;
  error: string | null;
  build_commit: string;
  config: EvalRunConfig;
  metrics: EvalRunMetrics | null;
  started_at: string;
  finished_at: string | null;
}

export interface EvalCaseResult {
  case_id: string | null;
  question: string;
  kind: 'relevant' | 'restricted';
  access_profile: AccessProfile;
  ranks: Record<EvalStage, number | null>;
  leaked: boolean;
  latency_ms: { embedding: number; hybridSql: number; rerank: number };
  answer: CaseAnswer | null;
}

export interface EvalCase {
  id: string;
  question: string;
  access_profile: AccessProfile;
  expected_evidence: string;
  kind: 'relevant' | 'restricted';
  is_sample: boolean;
}

/** Os números da ingestão de um documento novo. */
export interface UploadPayload {
  title: string;
  fileName: string;
  sourceType: SourceType;
  rawContent: string;
  defaultProfile: AccessProfile;
  chunkSize: number;
  chunkOverlap: number;
}

async function send(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers ?? (init?.body ? { 'Content-Type': 'application/json' } : undefined));
  // Com o login do dono, o servidor libera a cota dele e as ações sobre os documentos.
  const token = studyToken.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(`/api/rag${path}`, { ...init, headers });
}

async function read<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `O servidor respondeu ${res.status}.`);
  return data as T;
}

const request = async <T>(path: string, init?: RequestInit) => read<T>(await send(path, init));

const post = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) });

export type GuardrailStatus = 'passed' | 'failed' | 'skipped';
export type GuardrailVerdict = 'passed' | 'blocked-input' | 'no-context' | 'blocked-output' | 'no-documents' | 'clarify';

export interface GuardrailCheck {
  id: 'injection' | 'pii' | 'relevance' | 'citations' | 'faithfulness';
  stage: 'input' | 'retrieval' | 'output';
  label: string;
  status: GuardrailStatus;
  detail: string;
}

export interface FaithfulnessClaim {
  claim: string;
  sources: number[];
  supported: boolean;
  reason: string;
}

export interface GuardrailReport {
  verdict: GuardrailVerdict;
  checks: GuardrailCheck[];
  claims: FaithfulnessClaim[];
  draftAnswer: string | null;
  faithfulness: number | null;
}

export interface AskSource {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  fileName: string;
  chunkIndex: number;
  sectionHeading: string;
  accessProfile: AccessProfile;
  content: string;
  score: number;
}

export type GraphNode = 'entrada' | 'analisar' | 'esclarecer' | 'cache' | 'fila' | 'buscar' | 'responder' | 'verificar';

/** Um passo do grafo do LangGraph: o que o nó decidiu e para onde foi. */
export interface GraphStep {
  node: GraphNode;
  ms: number;
  model?: string;
  detail: string;
  next: GraphNode | 'fim';
  startedAt?: string;
  /** Só em `responder`: a espera, desde o envio, pela primeira palavra. */
  firstTextMs?: number;
  /** Só em `responder`, nas perguntas do Entendimento: a resposta aprovada, para a etapa Respostas mostrar de novo. */
  answer?: string;
  /** Só em `verificar`, nas perguntas do Entendimento: as afirmações conferidas. */
  claims?: FaithfulnessClaim[];
}

export type { QuestionAnalysis };

/** O que o cache semântico decidiu numa pergunta. */
export interface CacheInfo {
  status: 'hit' | 'miss' | 'off';
  kind?: 'exact' | 'semantic';
  similarity?: number;
  matchedQuestion?: string;
  reason?: string;
  savedUsd?: number;
  savedMs?: number;
  stored?: boolean;
}

/** O caminho da pergunta no grafo, devolvido junto com a resposta. */
export interface AskRoute {
  runId: string | null;
  question: string;
  analysis: QuestionAnalysis | null;
  answerModel: string | null;
  attempts: number;
  cache: CacheInfo | null;
  path: GraphNode[];
  steps: GraphStep[];
}

/** Uma execução do grafo gravada em rag.ask_runs. */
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
  verdict: RunVerdict;
  path: GraphNode[];
  steps: GraphStep[];
  totalMs: number;
  cache: CacheInfo | null;
  traceId: string | null;
  /** null nas perguntas gravadas antes de o rastreamento existir. */
  spans: TraceSpan[] | null;
  costUsd: number | null;
  faithfulness: number | null;
  errorKind: ErrorKind | null;
  feedback: FeedbackValue;
  /** A busca que esta pergunta fez (rag.queries). */
  queryId: string | null;
}

/** 'error': a pergunta falhou antes de ter resposta. */
export type RunVerdict = GuardrailVerdict | 'error';
export type ErrorKind = 'limite-anthropic' | 'recusa' | 'claude' | 'cohere' | 'banco' | 'outro';
export type FeedbackValue = 1 | -1 | null;
export type SpanType = 'node' | 'chat' | 'embeddings' | 'rerank' | 'retrieval';

/** Um span do OpenTelemetry, resumido. */
export interface TraceSpan {
  id: string;
  parentId: string | null;
  name: string;
  type: SpanType;
  startMs: number;
  ms: number;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  retries?: number;
  error?: string;
}

/** Indicadores das perguntas num período, sempre com o tamanho da amostra. */
export interface AskMetrics {
  days: number;
  questions: number;
  errors: number;
  verdicts: Partial<Record<RunVerdict, number>>;
  latency: { sample: number; p50: number | null; p95: number | null };
  cost: { sample: number; avgUsd: number | null; totalUsd: number };
  faithfulness: { sample: number; avg: number | null };
  cache: { lookups: number; hits: number };
  answers: { generated: number; secondAttempts: number };
  feedback: { up: number; down: number };
  stages: { node: GraphNode; sample: number; p50: number; p95: number }[];
  exportsToAzure: boolean;
}

export interface AskResult {
  route?: AskRoute;
  answer: string;
  model: string | null;
  sources: AskSource[];
  blockedByAccess: number;
  queryId: string | null;
  noDocuments: boolean;
  guardrails: GuardrailReport;
  timingsMs: { embedding: number; hybridSql: number; rerank: number; answer: number; verification: number; total: number };
}

/** A conferência das fontes rodou e aprovou (também vale para a resposta que veio do cache). */
export const isVerified = (r: AskResult) =>
  r.guardrails.verdict === 'passed' && r.guardrails.checks.filter((c) => c.id === 'faithfulness').at(-1)?.status === 'passed';

export interface AskParams {
  question: string;
  accessProfile: AccessProfile;
  history?: { role: 'user' | 'assistant'; text: string }[];
  source?: 'chat' | 'guardrails' | 'entendimento' | 'respostas';
  /** false: ignora o cache semântico e roda a pergunta inteira. */
  useCache?: boolean;
}

/** Pergunta e acompanha: `onLive` recebe os passos e o texto enquanto saem; a promessa traz a resposta conferida. */
async function ask(params: AskParams, onLive?: (live: LiveAsk) => void): Promise<AskResult> {
  const res = await send('/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: onLive ? 'text/event-stream' : 'application/json' },
    body: JSON.stringify({ history: [], source: 'guardrails', ...params }),
  });
  // Um erro antes de começar (limite de uso, pergunta vazia) vem como JSON comum.
  if (!onLive || !res.body || !res.headers.get('content-type')?.includes('text/event-stream')) return read<AskResult>(res);
  let live = LIVE_START;
  return readAskStream<AskResult>(res.body, (event) => onLive((live = applyEvent(live, event))));
}

/** Quanto quem está vendo ainda pode gastar (server/rag/quota.ts). */
export interface QuotaState {
  allowed: boolean;
  left: number;
  message: string;
}

export interface Quota {
  owner: boolean;
  document: QuotaState;
  evals: QuotaState;
}

export const ragApi = {
  quota: () => request<Quota>('/quota'),
  status: () => request<RagStatus>('/status'),
  listDocuments: () => request<{ documents: DocumentSummary[] }>('/documents').then((r) => r.documents),
  getDocument: (id: string) => request<{ document: DocumentDetail; chunks: StoredChunk[] }>(`/documents/${id}`),
  /** O PDF vai em bytes; o servidor devolve o texto para seguir a ingestão normal. */
  extractPdf: (file: File) =>
    request<{ text: string; pages: number }>('/extract-pdf', {
      method: 'POST',
      body: file,
      headers: { 'Content-Type': 'application/pdf' },
    }),
  /** Entra na fila e volta na hora; o andamento vem de documentQueue. */
  upload: (payload: UploadPayload) => post<{ jobId: string }>('/documents', payload),
  documentQueue: () => request<DocumentQueueState>('/queue/documents'),
  questionQueue: () => request<QuestionQueueState>('/queue/questions'),
  cacheEntries: () => request<{ entries: CacheEntry[] }>('/cache').then((r) => r.entries),
  setActive: (id: string, active: boolean) =>
    request<{ id: string; active: boolean }>(`/documents/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  setAccess: (id: string, section: string, profile: AccessProfile) =>
    request<{ chunks: number }>(`/documents/${id}/access`, { method: 'PATCH', body: JSON.stringify({ section, profile }) }),
  indexSamples: () => post<{ jobIds: string[] }>('/samples', {}),
  reindexAll: () => post<{ jobIds: string[] }>('/reindex', {}),
  reindex: (id: string, params: { chunkSize: number; chunkOverlap: number; defaultProfile: AccessProfile }) =>
    post<{ jobId: string }>(`/documents/${id}/reindex`, params),
  remove: (id: string) => request<void>(`/documents/${id}`, { method: 'DELETE' }),
  chunkEmbedding: (id: string) => request<ChunkEmbedding>(`/chunks/${id}/embedding`),
  search: (params: { query: string; accessProfile: AccessProfile; documentId: string | null; topN: number }) =>
    post<SearchResult>('/search', params),
  costs: (since?: string) => request<CostSummary>(`/costs${since ? `?since=${encodeURIComponent(since)}` : ''}`),
  resetCosts: () => post<{ resetAt: string }>('/costs/reset', {}),
  queries: () => request<{ queries: QuerySummary[] }>('/queries?limit=15').then((r) => r.queries),
  query: (id: string) => request<SearchResult>(`/queries/${id}`),
  ask,
  graph: () => request<{ mermaid: string; smallModel: string; largeModel: string }>('/graph'),
  askRuns: () => request<{ runs: StoredAskRun[] }>('/ask-runs?limit=15').then((r) => r.runs),
  /** As últimas execuções de uma pergunta exata com um perfil. */
  askRunsOf: (question: string, profile: AccessProfile) =>
    request<{ runs: StoredAskRun[] }>(`/ask-runs?${new URLSearchParams({ limit: '30', question, profile })}`).then((r) => r.runs),
  askRunsToReview: () => request<{ runs: StoredAskRun[] }>('/ask-runs?limit=15&review=1').then((r) => r.runs),
  askMetrics: (days: number) => request<AskMetrics>(`/metrics?days=${days}`),
  sendFeedback: (runId: string, value: FeedbackValue) => post<void>(`/ask-runs/${runId}/feedback`, { value }),
  evalCases: () => request<{ cases: EvalCase[] }>('/evals/cases').then((r) => r.cases),
  addEvalCase: (payload: { question: string; expectedEvidence: string; accessProfile: AccessProfile; kind: EvalCase['kind'] }) =>
    post<{ id: string }>('/evals/cases', payload),
  removeEvalCase: (id: string) => request<void>(`/evals/cases/${id}`, { method: 'DELETE' }),
  evalRuns: () => request<{ runs: EvalRun[] }>('/evals/runs').then((r) => r.runs),
  startEvalRun: (label: string, measureAnswers: boolean, golden: GoldenVersion | null) =>
    post<{ id: string }>('/evals/runs', { label, measureAnswers, golden }),
  reviewAnswer: (runId: string, question: string, correct: boolean | null) =>
    post<void>(`/evals/runs/${runId}/review`, { question, correct }),
  evalRun: (id: string) => request<EvalRun & { results: EvalCaseResult[] }>(`/evals/runs/${id}`),
};
