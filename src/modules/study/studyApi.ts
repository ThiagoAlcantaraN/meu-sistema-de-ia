/**
 * Cliente das rotas /api/study/*. O token do login fica no localStorage e vai
 * no cabeçalho Authorization; sem ele, nenhuma rota de estudo responde.
 */
import type { AppView } from '../../shared/types/domain';

export type StudyPage = 'home' | 'readme' | 'architecture' | 'tasks' | 'rag' | 'mcp' | 'fine-tuning' | 'skills';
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
    page: StudyPage;
    topic: string;
    total: number;
    started: number;
    due: number;
    accuracy: number | null;
    recall: number | null;
  }>;
  days: Array<{ day: string; reviews: number; xp: number; correct: number; questions: number }>;
  recent: Array<{ at: string; cardId: string; title: string; page: StudyPage; correct: number; rating: RatingName; nextDate: string }>;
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
  session: (page: StudyPage | 'all', early = false) =>
    call<StudySession>('/session', { method: 'POST', body: { page, early } }),
  grade: (sessionId: string, cardId: string, choices: number[], open: string) =>
    call<GradeResult>('/grade', { method: 'POST', body: { sessionId, cardId, choices, open } }),
  rate: (sessionId: string, cardId: string, rating: RatingName) =>
    call<RateResult>('/rate', { method: 'POST', body: { sessionId, cardId, rating } }),
  stats: () => call<StudyStats>('/stats'),
};

/** "2026-12-19" → "19/12". */
export const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};

export const inDaysLabel = (days: number) => (days <= 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`);
