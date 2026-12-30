import { studyRequest } from '../study/studyApi';

export type Period = 7 | 30;

export interface ObservabilityMetrics {
  totals: { users: number; sessions: number; views: number; errors: number; calls: number; failedCalls: number };
  days: Array<{ day: string; views: number; users: number }>;
  screens: Array<{ name: string; views: number; users: number }>;
  calls: Array<{ name: string; count: number; failed: number; avgMs: number; p95Ms: number }>;
  errors: Array<{ message: string; count: number; lastAt: string }>;
  /** Uma linha por sessão, da mais nova para a mais antiga. */
  visits: Array<{
    startedAt: string;
    endedAt: string;
    /** A, B, C… na ordem em que apareceram no período: a mesma letra é o mesmo navegador. */
    visitor: string;
    mine: boolean;
    /** Nome do link de entrevista que trouxe a visita. */
    origin: string | null;
    city: string;
    state: string;
    country: string;
    device: string;
    views: number;
    screens: string[];
  }>;
  /** Visitas por lugar; uf só existe no Brasil. */
  places: Array<{ uf: string | null; city: string; state: string; country: string; sessions: number }>;
}

export interface ObservabilityReport {
  /** O que falta no servidor para haver dados; null quando está pronto. */
  missing: 'app-id' | 'identity' | null;
  metrics: ObservabilityMetrics | null;
}

export const loadObservability = (days: Period, includeMine: boolean) => studyRequest<ObservabilityReport>(`/observability?days=${days}${includeMine ? '&mine=1' : ''}`);
