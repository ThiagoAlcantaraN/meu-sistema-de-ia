/**
 * Cliente das rotas /api/study/*. O token do login fica no localStorage e vai
 * no cabeçalho Authorization; sem ele, nenhuma rota de estudo responde.
 */
import type { AppView } from '../../shared/types/domain';

export type StudyPage = 'home' | 'readme' | 'architecture' | 'tasks' | 'rag' | 'mcp' | 'fine-tuning' | 'skills';
/** Trilha de estudo: uma tela, o guia de entrevista ('guia-ia'…) ou uma trilha do mentor ('vaga:<id>', 'entrevistas'). */
export type StudyTrack = string;
export type RatingName = 'again' | 'hard' | 'good' | 'easy';

/** Telas que têm cards; o Perfil e a própria página de Estudos não têm. */
export const STUDY_PAGE_OF: Partial<Record<AppView, StudyPage>> = {
  home: 'home',
  readme: 'readme',
  architecture: 'architecture',
  tasks: 'tasks',
  rag: 'rag',
  mcp: 'mcp',
  'fine-tuning': 'fine-tuning',
  skills: 'skills',
};

export const PAGE_LABELS: Record<StudyPage, string> = {
  home: 'Home',
  readme: 'Readme',
  architecture: 'Arquitetura',
  tasks: 'Gestão de tarefas',
  rag: 'RAG',
  mcp: 'MCP',
  'fine-tuning': 'Fine-tuning',
  skills: 'Skills',
};

export interface SessionCard {
  id: string;
  title: string;
  topic: string;
  isNew: boolean;
  levelLabel: string;
  choices: Array<{ question: string; options: string[] }>;
  open: string;
}

export interface StudySession {
  sessionId: string | null;
  label: string;
  cards: SessionCard[];
  leftAfterThis: number;
  nextDate: string | null;
}

export type Level = 'iniciante' | 'junior' | 'pleno' | 'senior' | 'especialista';

/** O nível que uma resposta mostrou, o porquê e o que faltou para o seguinte. */
export interface ShownLevel {
  level: Level;
  label: string;
  reason: string;
  nextStep: string;
}

export interface LevelStanding {
  level: Level;
  label: string;
  score: number;
  next: { level: Level; label: string; missing: number } | null;
}

export interface AreaLevel {
  area: string;
  label: string;
  /** Entra no nível geral. */
  core: boolean;
  standing: LevelStanding | null;
  answers: number;
  provisional: boolean;
  nextStep: string;
}

export interface LevelReport {
  overall: LevelStanding | null;
  measuredCore: number;
  totalCore: number;
  minCore: number;
  areas: AreaLevel[];
  scale: Array<{ level: Level; label: string; from: number }>;
  placementDone: boolean;
}

export interface PlacementQuestion {
  index: number;
  total: number;
  areaLabel: string;
  kind: 'choice' | 'open';
  question: string;
  options: string[];
}

export interface PlacementResult {
  report: LevelReport;
  answers: Array<{ areaLabel: string; question: string; answer: string; choiceCorrect: boolean | null; shown: ShownLevel }>;
  failed: number;
}

export interface QuestionResult {
  kind: 'choice' | 'open';
  question: string;
  correct: boolean;
  yourAnswer: string;
  feedback: string;
  couldAdd: string;
  modelAnswer: string;
  options?: string[];
  correctIndex?: number;
  cloze?: { text: string; answers: string[] } | null;
}

export interface GradeResult {
  cardId: string;
  title: string;
  results: QuestionResult[];
  correctCount: number;
  suggested: RatingName;
  daysIfRated: Record<RatingName, number>;
  source: string;
  shown: ShownLevel;
}

export interface RateResult {
  cardId: string;
  rating: RatingName;
  nextDate: string;
  inDays: number;
  xp: number;
  struggling: boolean;
  level: { areaLabel: string; before: LevelStanding | null; after: LevelStanding };
}

export interface StudyStats {
  totals: { xp: number; reviews: number; questions: number; correct: number; streak: number; studiedToday: boolean };
  cards: { total: number; new: number; due: number; learned: number };
  pages: Array<{
    page: StudyTrack;
    topic: string;
    label: string;
    total: number;
    started: number;
    due: number;
    accuracy: number | null;
    recall: number | null;
  }>;
  days: Array<{ day: string; reviews: number; xp: number; correct: number; questions: number }>;
  recent: Array<{ at: string; cardId: string; title: string; page: StudyTrack; pageLabel: string; correct: number; rating: RatingName; nextDate: string }>;
  dueToday: number;
}

const TOKEN_KEY = 'study-token';

export const studyToken = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Erro com o status HTTP, para a tela saber quando o login expirou (401). */
export class StudyApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** O plano gratuito do Azure desliga o servidor sem uso, e ligar de novo leva perto de um minuto. */
const ATTEMPT_MS = 30_000;
const GIVE_UP_MS = 120_000;
const RETRY_PAUSE_MS = 2_000;

/** O servidor ainda não respondeu de verdade: sem conexão, demora ou página de erro do Azure. */
class ServerAsleepError extends Error {}

/**
 * Chamada com o login da área privada; a tela Observabilidade também usa.
 * Leitura (GET) tem tempo máximo e tenta de novo até o servidor acordar. Envio
 * não se repete sozinho: poderia gravar ou cobrar duas vezes.
 */
export async function studyRequest<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (init?.method && init.method !== 'GET') return attempt<T>(path, init);
  const startedAt = Date.now();
  for (;;) {
    try {
      return await attempt<T>(path, init, AbortSignal.timeout(ATTEMPT_MS));
    } catch (error) {
      if (error instanceof StudyApiError) throw error;
      if (Date.now() - startedAt > GIVE_UP_MS) throw new Error('O servidor não respondeu em 2 minutos. Recarregue a página para tentar de novo.');
      await new Promise((resolve) => setTimeout(resolve, RETRY_PAUSE_MS));
    }
  }
}

async function attempt<T>(path: string, init?: { method?: string; body?: unknown }, signal?: AbortSignal): Promise<T> {
  const token = studyToken.get();
  const res = await fetch(`/api/study${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal,
  });
  // A API só responde JSON: HTML é a página de erro do Azure ou a versão antiga saindo do ar.
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new ServerAsleepError('O servidor está iniciando. Tente de novo em um minuto.');
  }
  const data = await res.json();
  if (!res.ok) throw new StudyApiError(data.error || `O servidor respondeu ${res.status}.`, res.status);
  return data as T;
}

export const studyApi = {
  login: (password: string) => studyRequest<{ token: string; expiresAt: string }>('/login', { method: 'POST', body: { password } }),
  check: () => studyRequest<{ ok: true }>('/check'),
  session: (page: StudyTrack, early = false) =>
    studyRequest<StudySession>('/session', { method: 'POST', body: { page, early } }),
  grade: (body: { sessionId: string; cardId: string; choices: number[]; open: string; choiceMs: number | null; thinkMs: number | null }) =>
    studyRequest<GradeResult>('/grade', { method: 'POST', body }),
  rate: (sessionId: string, cardId: string, rating: RatingName) =>
    studyRequest<RateResult>('/rate', { method: 'POST', body: { sessionId, cardId, rating } }),
  stats: () => studyRequest<StudyStats>('/stats'),
  level: () => studyRequest<LevelReport>('/level'),
  currentPlacement: () =>
    studyRequest<{ id: string; question: PlacementQuestion | null; openCount: number } | null>('/placement/current'),
  startPlacement: () => studyRequest<{ id: string; question: PlacementQuestion }>('/placement', { method: 'POST', body: {} }),
  answerPlacement: (body: { id: string; index: number; choice: number | null; open: string; ms: number; thinkMs: number | null }) =>
    studyRequest<{ question: PlacementQuestion | null }>('/placement/answer', { method: 'POST', body }),
  finishPlacement: (id: string) => studyRequest<PlacementResult>('/placement/finish', { method: 'POST', body: { id } }),
  jobs: () => studyRequest<JobRow[]>('/jobs'),
  createJob: (body: { company: string; role: string; description: string }) => studyRequest<{ id: string }>('/jobs', { method: 'POST', body }),
  deleteJob: (id: string) => studyRequest<{ ok: true }>(`/jobs/${id}`, { method: 'DELETE' }),
  interviews: () => studyRequest<InterviewRow[]>('/interviews'),
  createInterview: (body: { company: string; jobId: string | null; transcript: string }) =>
    studyRequest<{ id: string }>('/interviews', { method: 'POST', body }),
  deleteInterview: (id: string) => studyRequest<{ ok: true }>(`/interviews/${id}`, { method: 'DELETE' }),
  defense: () => studyRequest<DefenseQuestion[]>('/defense'),
  drill: (body: { question: string; answer: string; jobId: string | null; count: boolean; defenseId?: string; spokenSeconds?: number }) => studyRequest<DrillResult>('/drill', { method: 'POST', body }),
  profile: () => studyRequest<{ text: string; updatedAt: string | null }>('/profile'),
  saveProfile: (text: string) => studyRequest<{ text: string; updatedAt: string | null }>('/profile', { method: 'PUT', body: { text } }),
  plan: () => studyRequest<{ plan: MentorPlan; generatedAt: string } | null>('/plan'),
  buildPlan: () => studyRequest<{ plan: MentorPlan; generatedAt: string }>('/plan', { method: 'POST', body: {} }),
};

// ── Mentor ──────────────────────────────────────────────────────────────────

export interface MentorCard {
  title: string;
  points: string[];
  source: string;
}

/** Um requisito ou tema: o que já treino nele e o que virou treino novo. */
export interface Coverage {
  status: 'known' | 'new' | 'none';
  cards: Array<{ title: string; isNew: boolean; studied: boolean }>;
}

export type RequirementLevel = 'forte' | 'parcial' | 'lacuna';

export interface JobAnalysis {
  summary: string;
  fitScore: number;
  fitVerdict: string;
  requirements: Array<{ requirement: string; level: RequirementLevel; evidence: string; cardIds: string[] }>;
  newCards: MentorCard[];
  questions: Array<{ question: string; why: string; outline: string[]; avoid: string }>;
  pitch: string;
  emphasize: string[];
  risks: Array<{ risk: string; howToHandle: string }>;
}

export type AnalysisStatus = 'processing' | 'ready' | 'error';

export interface JobRow {
  id: string;
  createdAt: string;
  company: string;
  role: string;
  description: string;
  status: AnalysisStatus;
  error: string | null;
  analysis: JobAnalysis | null;
  coverage: Coverage[];
  cardCount: number;
}

export interface InterviewAnalysis {
  summary: string;
  scores: Array<{ dimension: string; score: number; comment: string }>;
  strengths: string[];
  moments: Array<{ quote: string; kind: string; problem: string; better: string }>;
  habits: string[];
  topics?: Array<{ topic: string; performance: 'bem' | 'parcial' | 'mal'; cardIds: string[] }>;
  newCards: MentorCard[];
  nextSteps: string[];
}

export interface InterviewRow {
  id: string;
  createdAt: string;
  company: string;
  jobId: string | null;
  status: AnalysisStatus;
  error: string | null;
  analysis: InterviewAnalysis | null;
  coverage: Coverage[];
  cardCount: number;
  words: number;
}

/** Pergunta difícil sobre este projeto. */
export interface DefenseQuestion {
  id: string;
  theme: string;
  question: string;
  seconds: number;
  facts: string[];
  followUp: string;
}

export interface DrillResult {
  score: number;
  verdict: string;
  strengths: string[];
  gaps: string[];
  better: string;
  areaLabel: string;
  shown: ShownLevel;
  /** Se esta tentativa entrou na conta do nível. */
  counted: boolean;
}

export interface MentorPlan {
  headline: string;
  priorities: Array<{ title: string; why: string; action: string; track: string }>;
  habits: string[];
  week: Array<{ day: string; task: string }>;
}

export const INTERVIEW_TRACK = 'entrevistas';
export const jobTrack = (jobId: string) => `vaga:${jobId}`;

/** "2026-12-18T22:32:00Z" → "18/12/2026". */
export const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

/** "2026-12-19" → "19/12". */
export const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};

export const inDaysLabel = (days: number) => (days <= 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`);
