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
}

export interface RateResult {
  cardId: string;
  rating: RatingName;
  nextDate: string;
  inDays: number;
  xp: number;
  struggling: boolean;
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

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const token = studyToken.get();
  const res = await fetch(`/api/study${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new StudyApiError(data.error || `O servidor respondeu ${res.status}.`, res.status);
  return data as T;
}

export const studyApi = {
  login: (password: string) => call<{ token: string; expiresAt: string }>('/login', { method: 'POST', body: { password } }),
  check: () => call<{ ok: true }>('/check'),
  session: (page: StudyTrack, early = false) =>
    call<StudySession>('/session', { method: 'POST', body: { page, early } }),
  grade: (sessionId: string, cardId: string, choices: number[], open: string) =>
    call<GradeResult>('/grade', { method: 'POST', body: { sessionId, cardId, choices, open } }),
  rate: (sessionId: string, cardId: string, rating: RatingName) =>
    call<RateResult>('/rate', { method: 'POST', body: { sessionId, cardId, rating } }),
  stats: () => call<StudyStats>('/stats'),
  jobs: () => call<JobRow[]>('/jobs'),
  createJob: (body: { company: string; role: string; description: string }) => call<{ id: string }>('/jobs', { method: 'POST', body }),
  deleteJob: (id: string) => call<{ ok: true }>(`/jobs/${id}`, { method: 'DELETE' }),
  interviews: () => call<InterviewRow[]>('/interviews'),
  createInterview: (body: { company: string; jobId: string | null; transcript: string }) =>
    call<{ id: string }>('/interviews', { method: 'POST', body }),
  deleteInterview: (id: string) => call<{ ok: true }>(`/interviews/${id}`, { method: 'DELETE' }),
  drill: (body: { question: string; answer: string; jobId: string | null }) => call<DrillResult>('/drill', { method: 'POST', body }),
  profile: () => call<{ text: string; updatedAt: string | null }>('/profile'),
  saveProfile: (text: string) => call<{ text: string; updatedAt: string | null }>('/profile', { method: 'PUT', body: { text } }),
  plan: () => call<{ plan: MentorPlan; generatedAt: string } | null>('/plan'),
  buildPlan: () => call<{ plan: MentorPlan; generatedAt: string }>('/plan', { method: 'POST', body: {} }),
};

// ── Mentor ──────────────────────────────────────────────────────────────────

export interface MentorCard {
  title: string;
  points: string[];
  source: string;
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
  cardCount: number;
}

export interface InterviewAnalysis {
  summary: string;
  scores: Array<{ dimension: string; score: number; comment: string }>;
  strengths: string[];
  moments: Array<{ quote: string; kind: string; problem: string; better: string }>;
  habits: string[];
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
  cardCount: number;
  words: number;
}

export interface DrillResult {
  score: number;
  verdict: string;
  strengths: string[];
  gaps: string[];
  better: string;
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
