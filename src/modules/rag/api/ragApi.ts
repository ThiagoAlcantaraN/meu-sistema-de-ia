/**
 * Cliente da API da pipeline de RAG (server/routes/rag.ts).
 * Tudo o que a tela mostra vem do banco (Postgres + pgvector) e da Cohere.
 */
import type { AccessProfile } from '../../../shared/types/domain';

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

export type SourceType = 'md' | 'txt' | 'csv' | 'json';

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
}

export interface ChunkEmbedding {
  embedding: number[];
  neighbours: { id: string; chunk_index: number; section_heading: string; similarity: number }[];
}

export interface SearchHit {
  chunkId: string;
  documentId: string;
  chunkIndex: number;
  sectionHeading: string;
  accessProfile: string;
  content: string;
  lexical: { rank: number; score: number } | null;
  semantic: { rank: number; score: number } | null;
  rrfScore: number;
  fusedRank: number;
}

export interface SearchResult {
  queryId: string;
  query: string;
  accessProfile: AccessProfile;
  terms: string[];
  tsquery: string;
  blockedByAccess: number;
  searchable: number;
  hits: SearchHit[];
  reranked: { chunkId: string; rank: number; previousRank: number; score: number }[];
  embeddingModel: string;
  rerankModel: string;
  timingsMs: { embedding: number; hybridSql: number; rerank: number; total: number };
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
}

export interface EvalCase {
  id: string;
  question: string;
  access_profile: AccessProfile;
  expected_evidence: string;
  kind: 'relevant' | 'restricted';
  is_sample: boolean;
}

export interface UploadPayload {
  title: string;
  fileName: string;
  sourceType: SourceType;
  rawContent: string;
  defaultProfile: AccessProfile;
  chunkSize: number;
  chunkOverlap: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/rag${path}`, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `O servidor respondeu ${res.status}.`);
  return data as T;
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const ragApi = {
  status: () => request<RagStatus>('/status'),
  listDocuments: () => request<{ documents: DocumentSummary[] }>('/documents').then((r) => r.documents),
  getDocument: (id: string) => request<{ document: DocumentDetail; chunks: StoredChunk[] }>(`/documents/${id}`),
  upload: (payload: UploadPayload) =>
    post<{ id: string; created: boolean; version: number; replaced: number }>('/documents', payload),
  setActive: (id: string, active: boolean) =>
    request<{ id: string; active: boolean }>(`/documents/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  indexSamples: () => post<{ ids: string[] }>('/samples', {}),
  reindex: (id: string, params: { chunkSize: number; chunkOverlap: number; defaultProfile: AccessProfile }) =>
    post<{ id: string }>(`/documents/${id}/reindex`, params),
  remove: (id: string) => request<void>(`/documents/${id}`, { method: 'DELETE' }),
  chunkEmbedding: (id: string) => request<ChunkEmbedding>(`/chunks/${id}/embedding`),
  search: (params: { query: string; accessProfile: AccessProfile; documentId: string | null; topN: number }) =>
    post<SearchResult>('/search', params),
  evalCases: () => request<{ cases: EvalCase[] }>('/evals/cases').then((r) => r.cases),
  addEvalCase: (payload: { question: string; expectedEvidence: string; accessProfile: AccessProfile; kind: EvalCase['kind'] }) =>
    post<{ id: string }>('/evals/cases', payload),
  removeEvalCase: (id: string) => request<void>(`/evals/cases/${id}`, { method: 'DELETE' }),
  evalRuns: () => request<{ runs: EvalRun[] }>('/evals/runs').then((r) => r.runs),
  startEvalRun: (label: string) => post<{ id: string }>('/evals/runs', { label }),
  evalRun: (id: string) => request<EvalRun & { results: EvalCaseResult[] }>(`/evals/runs/${id}`),
};
