import type { AskResult, CacheInfo, GraphStep, QuestionAnalysis, RunVerdict, StoredAskRun } from '../../api/ragApi';
import type { AccessProfile } from '../../../../shared/types/domain';
import type { Turn } from '../../data/exampleQuestions';
import type { LiveAsk } from '../../engine/liveAsk';

/** O que a tela mostra de uma pergunta, venha ela de agora ou do banco. */
export interface RunView {
  id: string | null;
  createdAt: string | null;
  question: string;
  history: Turn[];
  accessProfile: AccessProfile;
  analysis: QuestionAnalysis | null;
  answerModel: string | null;
  attempts: number;
  /** null: ainda rodando. */
  verdict: RunVerdict | null;
  steps: GraphStep[];
  totalMs: number;
  cache: CacheInfo | null;
  /** O que o agente perguntou de volta. Só na pergunta feita agora: o banco guarda o caminho, não o texto. */
  clarification?: string;
}

export const fromStored = (r: StoredAskRun, history: Turn[] = []): RunView => ({
  id: r.id,
  createdAt: r.createdAt,
  question: r.question,
  history,
  accessProfile: r.accessProfile as AccessProfile,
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

/** A pergunta em andamento: o caminho cresce conforme os nós terminam. */
export const fromLive = (live: LiveAsk, question: string, profile: AccessProfile, history: Turn[]): RunView => ({
  id: null,
  createdAt: null,
  question,
  history,
  accessProfile: profile,
  analysis: live.analysis,
  answerModel: null,
  attempts: 0,
  verdict: null,
  steps: live.steps as GraphStep[],
  totalMs: 0,
  cache: null,
});

export const fromResult = (r: AskResult, profile: AccessProfile, history: Turn[]): RunView | null =>
  r.route
    ? {
        id: r.route.runId,
        createdAt: new Date().toISOString(),
        question: r.route.question,
        history,
        accessProfile: profile,
        analysis: r.route.analysis,
        answerModel: r.route.answerModel,
        attempts: r.route.attempts,
        verdict: r.guardrails.verdict,
        steps: r.route.steps,
        totalMs: r.timingsMs.total,
        cache: r.route.cache,
        clarification: r.guardrails.verdict === 'clarify' ? r.answer : undefined,
      }
    : null;
