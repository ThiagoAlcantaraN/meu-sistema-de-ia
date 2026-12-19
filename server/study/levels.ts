/**
 * Nível de senioridade por área, a partir das respostas (evidências).
 *
 * Cada resposta corrigida vale de 0 a 100:
 * - 75% é o nível que a resposta aberta mostrou (a régua está em LEVEL_RUBRIC);
 * - 25% são as perguntas rápidas, que valem conforme a dificuldade em que foram feitas;
 * - a velocidade soma ou tira até 5 pontos, e só quando a resposta se sustenta:
 *   responder depressa e errado não ajuda.
 *
 * O nível da área é a média das últimas 8 evidências, com as recentes pesando
 * mais. O nível geral é a média das áreas técnicas já medidas; produto e
 * comunicação aparecem à parte, para não esconder uma lacuna técnica.
 */
import type { StudyCard } from './cards';
import { requirePool } from './db';

export const LEVELS = ['iniciante', 'junior', 'pleno', 'senior', 'especialista'] as const;
export type Level = (typeof LEVELS)[number];
/** Dificuldade de uma pergunta: não existe pergunta de iniciante. */
export type QuestionLevel = Exclude<Level, 'iniciante'>;

export const LEVEL_LABEL: Record<Level, string> = {
  iniciante: 'Iniciante',
  junior: 'Júnior',
  pleno: 'Pleno',
  senior: 'Sênior',
  especialista: 'Especialista',
};

/** Pontuação em que cada nível começa. */
const LEVEL_FLOOR: Record<Level, number> = { iniciante: 0, junior: 20, pleno: 42, senior: 68, especialista: 88 };
/** Quanto vale uma resposta aberta que mostra cada nível: perto do meio da faixa. */
const OPEN_POINTS: Record<Level, number> = { iniciante: 5, junior: 30, pleno: 55, senior: 80, especialista: 95 };
/** Quanto vale acertar uma pergunta rápida feita em cada dificuldade. */
const CHOICE_POINTS: Record<QuestionLevel, number> = { junior: 35, pleno: 60, senior: 85, especialista: 95 };
const CHOICE_MISS = 10;
const OPEN_WEIGHT = 0.75;
const SPEED_POINTS = 5;
const WINDOW = 8;
const DECAY = 0.8;
const MIN_CORE_AREAS = 3;

/** A régua que o corretor usa na resposta aberta. */
export const LEVEL_RUBRIC = [
  'shownLevel: o nível de senioridade que a RESPOSTA mostra, pelo conteúdo e não pelo tamanho, pela gramática nem pela segurança do tom. As respostas são curtas: não exija tudo, use o degrau mais alto que ela sustenta.',
  '- iniciante: em branco, "não sei", ou errada na ideia central.',
  '- junior: sabe o que é e para que serve, em termos corretos mas genéricos; não explica o mecanismo nem aplica ao caso.',
  '- pleno: explica como funciona e aplica ao caso da pergunta, com ao menos um cuidado ou limite real.',
  '- senior: decide, com trade-offs ou alternativas descartadas, e trata o que quebra em produção (falha, custo, segurança, escala) ou como mediria o resultado.',
  '- especialista: além do sênior, traz uma consequência não óbvia ou uma condição precisa que muda a decisão, com mecanismo ou número que a sustenta.',
  'Termos da moda soltos, sem explicação, não sobem o nível. Um erro técnico relevante limita a resposta a junior. Na dúvida entre dois níveis, escolha o menor.',
  'levelReason: uma frase com o que na resposta sustenta esse nível, falando com a pessoa (você), sem citar o nome dos níveis.',
  'nextStep: uma frase com o que, concretamente, faltou dizer para soar um nível acima, sem citar o nome dos níveis; vazio se especialista.',
].join('\n');

// ── Áreas ──────────────────────────────────────────────────────────────────

export const AREAS = ['ia', 'rag', 'agentes', 'producao', 'arquitetura', 'python', 'entrega', 'entrevista'] as const;
export type Area = (typeof AREAS)[number];

export const AREA_LABEL: Record<Area, string> = {
  ia: 'LLMs, contexto e fine-tuning',
  rag: 'RAG e busca',
  agentes: 'Agentes, tools e MCP',
  producao: 'IA em produção (evals, custo, segurança)',
  arquitetura: 'Arquitetura de software, dados e nuvem',
  python: 'Python para IA',
  entrega: 'Produto e gestão da entrega',
  entrevista: 'Experiência e comunicação na entrevista',
};
/** Áreas que formam o nível geral. */
export const CORE_AREAS: Area[] = ['ia', 'rag', 'agentes', 'producao', 'arquitetura', 'python'];

export const AREA_GUIDE = `area: a competência que está sendo treinada, um destes ids: ${AREAS.map((a) => `${a} (${AREA_LABEL[a]})`).join('; ')}.`;

const PAGE_AREA: Record<string, Area> = {
  home: 'ia',
  readme: 'ia',
  architecture: 'arquitetura',
  tasks: 'entrega',
  rag: 'rag',
  mcp: 'agentes',
  'fine-tuning': 'ia',
  skills: 'agentes',
  'guia-ia': 'ia',
  'guia-sw': 'arquitetura',
  'guia-python': 'python',
};

const inArea = (area: Area, ids: string[]): Record<string, Area> => Object.fromEntries(ids.map((id) => [id, area]));

/** Cards cuja área é diferente da área da trilha em que estão. */
const CARD_AREA: Record<string, Area> = {
  ...inArea('rag', [
    'ia-contexto-longo-vs-rag', 'ia-pipeline-rag', 'ia-versionamento-rag', 'ia-rbac-rag', 'ia-embeddings-banco-vetorial', 'ia-sql-e-rag', 'ia-graphrag',
  ]),
  ...inArea('agentes', [
    'roteamento-langgraph', 'ia-n8n-vs-codigo', 'ia-agentes-especialistas', 'ia-hitl', 'ia-memoria', 'ia-mcp-vs-api', 'ia-auditoria-autonomia',
  ]),
  ...inArea('producao', [
    'llm-como-juiz', 'cache-semantico', 'ia-escolha-modelo', 'ia-harness', 'ia-evals-producao', 'ia-latencia', 'ia-resiliencia',
    'ia-seguranca-pii', 'ia-finops', 'ia-rollout', 'ia-poc-vs-producao', 'ia-cloud-vs-local', 'ia-mlops-llmops',
    'observabilidade-de-rag', 'opentelemetry-genai',
  ]),
  ...inArea('arquitetura', ['ia-case-end-to-end', 'ia-comunicacao-tradeoffs']),
};

export const isArea = (value: unknown): value is Area => AREAS.includes(value as Area);

export function areaOf(card: StudyCard): Area {
  if (isArea(card.area)) return card.area;
  return CARD_AREA[card.id] ?? PAGE_AREA[card.page] ?? 'arquitetura';
}

// ── Pontuação de uma resposta ──────────────────────────────────────────────

/** 1 até `fast`, 0 a partir de `slow`, linear no meio. */
const pace = (ms: number, fast: number, slow: number) => Math.max(0, Math.min(1, (slow - ms) / (slow - fast)));

/**
 * Velocidade de 0 a 1: o tempo médio nas perguntas rápidas e o tempo até
 * começar a escrever a aberta. O tempo digitando não conta: mede teclado.
 */
function speedOf(choiceMs: number | null, thinkMs: number | null): number | null {
  const parts: number[] = [];
  if (choiceMs !== null) parts.push(pace(choiceMs, 20_000, 60_000));
  if (thinkMs !== null) parts.push(pace(thinkMs, 15_000, 60_000));
  return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
}

export interface AnswerSignals {
  shownLevel: Level;
  questionLevel: QuestionLevel | null;
  choicesCorrect: number;
  choicesTotal: number;
  /** Tempo médio por pergunta rápida. */
  choiceMs: number | null;
  /** Tempo até começar a escrever a resposta aberta. */
  thinkMs: number | null;
}

export function scoreAnswer(s: AnswerSignals): number {
  let score = OPEN_POINTS[s.shownLevel];
  if (s.choicesTotal > 0 && s.questionLevel) {
    const missed = s.choicesTotal - s.choicesCorrect;
    const choices = (s.choicesCorrect * CHOICE_POINTS[s.questionLevel] + missed * CHOICE_MISS) / s.choicesTotal;
    score = score * OPEN_WEIGHT + choices * (1 - OPEN_WEIGHT);
  }
  const speed = s.shownLevel === 'iniciante' ? null : speedOf(s.choiceMs, s.thinkMs);
  if (speed !== null) score += (speed - 0.5) * 2 * SPEED_POINTS;
  return Math.round(Math.max(0, Math.min(100, score)) * 100) / 100;
}

export const levelFor = (score: number): Level => [...LEVELS].reverse().find((l) => score >= LEVEL_FLOOR[l]) ?? 'iniciante';

/** Tempo vindo do navegador: só aceita um número plausível (até 30 minutos). */
export const cleanMs = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), 30 * 60_000) : null;

// ── Evidências no banco ────────────────────────────────────────────────────

export interface Evidence extends AnswerSignals {
  kind: 'review' | 'placement' | 'drill';
  area: Area;
  cardId: string | null;
  question: string;
  answer: string;
  reason: string;
  nextStep: string;
}

interface Queryable {
  query: (sql: string, params: unknown[]) => Promise<unknown>;
}

export async function insertEvidence(db: Queryable, e: Evidence) {
  await db.query(
    `INSERT INTO study.evidence
       (kind, area, card_id, question, answer, question_level, shown_level, choices_correct, choices_total, choice_ms, think_ms, score, reason, next_step)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      e.kind, e.area, e.cardId, e.question, e.answer, e.questionLevel, e.shownLevel,
      e.choicesCorrect, e.choicesTotal, e.choiceMs, e.thinkMs, scoreAnswer(e), e.reason, e.nextStep,
    ]
  );
}

// ── Nível atual ────────────────────────────────────────────────────────────

export interface LevelStanding {
  level: Level;
  label: string;
  score: number;
  next: { level: Level; label: string; missing: number } | null;
}

export interface AreaLevel {
  area: Area;
  label: string;
  core: boolean;
  standing: LevelStanding | null;
  answers: number;
  /** Menos de 3 respostas: o nível ainda é uma primeira estimativa. */
  provisional: boolean;
  /** O que faltou para soar um nível acima, na última resposta. */
  nextStep: string;
}

export interface LevelReport {
  overall: LevelStanding | null;
  measuredCore: number;
  totalCore: number;
  /** Quantas áreas técnicas precisam de medida para haver um nível geral. */
  minCore: number;
  areas: AreaLevel[];
  scale: Array<{ level: Level; label: string; from: number }>;
  placementDone: boolean;
}

function standingOf(score: number): LevelStanding {
  const level = levelFor(score);
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  return {
    level,
    label: LEVEL_LABEL[level],
    score: Math.floor(score),
    next: next ? { level: next, label: LEVEL_LABEL[next], missing: LEVEL_FLOOR[next] - Math.floor(score) } : null,
  };
}

/** Média com as evidências recentes pesando mais; a lista vem da mais nova para a mais antiga. */
function weightedScore(scores: number[]): number {
  let total = 0;
  let weights = 0;
  scores.slice(0, WINDOW).forEach((s, i) => {
    const w = DECAY ** i;
    total += s * w;
    weights += w;
  });
  return total / weights;
}

export async function levelReport(): Promise<LevelReport> {
  const db = requirePool();
  const [recent, placed] = await Promise.all([
    db.query<{ area: string; score: string; next_step: string; total: string }>(
      `SELECT area, score, next_step, total FROM (
         SELECT area, score, next_step,
                count(*) OVER (PARTITION BY area) AS total,
                row_number() OVER (PARTITION BY area ORDER BY created_at DESC, id) AS n
           FROM study.evidence
       ) e WHERE n <= ${WINDOW} ORDER BY area, n`
    ),
    db.query<{ done: boolean }>(`SELECT EXISTS (SELECT 1 FROM study.evidence WHERE kind = 'placement') AS done`),
  ]);
  const raw = new Map<Area, number>();
  const areas = AREAS.map((area): AreaLevel => {
    const own = recent.rows.filter((r) => r.area === area);
    if (own.length) raw.set(area, weightedScore(own.map((r) => Number(r.score))));
    const answers = Number(own[0]?.total ?? 0);
    return {
      area,
      label: AREA_LABEL[area],
      core: CORE_AREAS.includes(area),
      standing: raw.has(area) ? standingOf(raw.get(area)!) : null,
      answers,
      provisional: answers < 3,
      nextStep: own[0]?.next_step ?? '',
    };
  });
  const core = CORE_AREAS.filter((a) => raw.has(a));
  return {
    overall: core.length >= MIN_CORE_AREAS ? standingOf(core.reduce((sum, a) => sum + raw.get(a)!, 0) / core.length) : null,
    measuredCore: core.length,
    totalCore: CORE_AREAS.length,
    minCore: MIN_CORE_AREAS,
    areas,
    scale: LEVELS.map((level) => ({ level, label: LEVEL_LABEL[level], from: LEVEL_FLOOR[level] })),
    placementDone: placed.rows[0].done,
  };
}

/** A dificuldade das próximas perguntas de uma área: o nível atual dela, ou pleno enquanto não há medida. */
export function questionLevelFor(report: LevelReport, area: Area): QuestionLevel {
  const level = report.areas.find((a) => a.area === area)?.standing?.level ?? 'pleno';
  return level === 'iniciante' ? 'junior' : level;
}

/** Resumo em texto para o mentor montar o plano. */
export function levelText(report: LevelReport): string {
  const lines = report.areas.map((a) =>
    a.standing
      ? `- ${a.label}: ${a.standing.label} (${a.standing.score}/100, ${a.answers} respostas${a.provisional ? ', estimativa inicial' : ''})${a.nextStep ? `. Para subir: ${a.nextStep}` : ''}`
      : `- ${a.label}: ainda não medida`
  );
  return `Geral: ${report.overall ? `${report.overall.label} (${report.overall.score}/100)` : 'ainda sem medida suficiente'}\n${lines.join('\n')}`;
}
