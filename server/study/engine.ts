/**
 * Motor de estudo: o método da Skill spaced-repetition levado para o site.
 *
 * - Agendamento: FSRS (ts-fsrs), sem passos de minutos e sem fuzz, com as datas
 *   presas ao meio-dia para contar dias de calendário, como o sr.py da Skill.
 * - Sessão: até 2 cards, os vencidos primeiro e os novos completando.
 * - Perguntas: 2 curtas de múltipla escolha (cada uma sobre um ponto diferente)
 *   e 1 aberta, no estilo de entrevista, geradas de novo a cada revisão.
 * - Correção: as de múltipla escolha conferidas aqui; a aberta pelo modelo
 *   maior, que aprova quando a ideia central está certa.
 * - Nível: as perguntas saem na dificuldade do meu nível na área, e cada conceito
 *   avaliado vira uma evidência de senioridade (levels.ts).
 *
 * O custo dessas chamadas não entra no painel de custo do RAG, que é público.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { betaJSONSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { Rating, TypeConvert, createEmptyCard, fsrs, generatorParameters, type Card, type Grade } from 'ts-fsrs';
import { claudeClient } from '../ai/claudeClient';
import { LARGE_MODEL, SMALL_MODEL } from '../rag/askGraph';
import { PAGE_TOPICS, type StudyCard } from './cards';
import { StudyError, requirePool } from './db';
import {
  AREA_LABEL,
  LEVELS,
  LEVEL_LABEL,
  LEVEL_RUBRIC,
  areaOf,
  insertEvidence,
  levelReport,
  questionLevelFor,
  type Level,
  type LevelStanding,
  type QuestionLevel,
} from './levels';
import { allCards, trackLabel, trackTopic } from './mentor';

export { StudyError };

export const SESSION_SIZE = 2;
const STRUGGLING = 3; // "again" entre as 4 últimas revisões de um card
const XP_PER_CORRECT = 10;
const XP_PER_CARD = 5;
const TIME_ZONE = 'America/Sao_Paulo';

export type RatingName = 'again' | 'hard' | 'good' | 'easy';
const RATINGS: Record<RatingName, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const scheduler = fsrs(generatorParameters({ enable_fuzz: false, enable_short_term: false }));

/** Hoje no fuso do Brasil, como AAAA-MM-DD. */
const todayIso = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
/** O FSRS conta blocos de 24h; ancorar no meio-dia faz ele contar dias de calendário. */
const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const daysBetween = (fromIso: string, toIso: string) => Math.round((noon(toIso).getTime() - noon(fromIso).getTime()) / 86_400_000);

interface StoredState {
  card_id: string;
  fsrs: unknown;
  due: Date;
}

async function loadStates(): Promise<Map<string, Card>> {
  const { rows } = await requirePool().query<StoredState>('SELECT card_id, fsrs, due FROM study.card_state');
  return new Map(rows.map((r) => [r.card_id, TypeConvert.card(r.fsrs as Card)]));
}

/** Dias até o card voltar para cada nota dada hoje (o days_if_rated da Skill). */
function daysIfRated(state: Card | undefined): Record<RatingName, number> {
  const today = todayIso();
  const preview = scheduler.repeat(state ?? createEmptyCard(noon(today)), noon(today));
  const out = {} as Record<RatingName, number>;
  for (const [name, grade] of Object.entries(RATINGS) as [RatingName, Grade][]) {
    out[name] = daysBetween(today, dayOf(preview[grade].card.due));
  }
  return out;
}

// ── Perguntas ──────────────────────────────────────────────────────────────

export interface ChoiceQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

export interface GeneratedQuestions {
  choices: ChoiceQuestion[];
  open: string;
}

const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    choices: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          correct: { type: 'integer' },
          explanation: { type: 'string' },
        },
        required: ['question', 'options', 'correct', 'explanation'],
        additionalProperties: false,
      },
    },
    open: { type: 'string' },
  },
  required: ['choices', 'open'],
  additionalProperties: false,
} as const;

const QUESTIONS_SYSTEM = [
  'Você prepara uma revisão de repetição espaçada, em português do Brasil, para alguém que estuda IA para entrevistas de emprego.',
  'Recebe um conceito, os pontos-chave (o gabarito) e, se houver, as perguntas feitas nas últimas revisões.',
  'Gere exatamente 2 perguntas de múltipla escolha (choices) e 1 pergunta aberta (open).',
  '- Cada pergunta de múltipla escolha cobre um ponto diferente do gabarito, em uma frase. 4 alternativas curtas, uma só correta; as erradas são plausíveis (confusões comuns), nunca absurdas, e do mesmo tamanho aproximado da certa. correct é o índice (0 a 3) da correta; varie a posição.',
  '- explanation: uma frase que já é a resposta, dita em primeira pessoa como numa entrevista, sem comentar a própria frase (nada de "é isso que eu diria").',
  '- open: uma frase que peça para explicar o conceito como um todo em 2 a 4 frases, como um entrevistador perguntaria, de preferência num caso concreto.',
  '- Um termo técnico que a pessoa talvez não conheça vem com uma definição curta entre parênteses, a menos que o termo seja a própria resposta. A pergunta não entrega a resposta.',
  '- DIFICULDADE é o nível de quem responde e vale para as 3 perguntas. junior: o que é e para que serve. pleno: como funciona e como aplicar num caso. senior: decidir entre alternativas, o que quebra em produção, custo e limites. especialista: um caso em que a regra usual não vale, ou a consequência não óbvia de uma decisão. A resposta certa das choices sai dos pontos-chave ou de uma consequência direta deles. Nunca cite a dificuldade nem o nível da pessoa no texto da pergunta.',
  '- As choices também mudam com a DIFICULDADE. junior: reconhecer a definição ou a finalidade. pleno: o que acontece ou o que fazer num caso simples. senior: um cenário curto de produção com um sintoma ou uma restrição, e qual é a melhor decisão; as 4 alternativas são decisões que alguém competente defenderia, e só o detalhe do cenário mostra a certa. especialista: um cenário em que a prática usual falha, e por quê. O cenário cabe em até 2 frases.',
  '- Se houver perguntas anteriores, mude o ângulo: outro caso, uma falha, uma comparação. Comece pelos pontos que a pessoa errou antes.',
].join('\n');

export async function generateQuestions(card: StudyCard, history: string[], level: QuestionLevel): Promise<GeneratedQuestions> {
  if (!claudeClient) throw new StudyError('A chave da Anthropic não está configurada.', 503);
  const response = await claudeClient.beta.messages.parse({
    model: SMALL_MODEL,
    max_tokens: 3000,
    output_config: { effort: 'low', format: betaJSONSchemaOutputFormat(QUESTIONS_SCHEMA) },
    system: QUESTIONS_SYSTEM,
    messages: [
      {
        role: 'user',
        content: [
          `CONCEITO: ${card.title} (${card.topic})`,
          `DIFICULDADE: ${level}`,
          `PONTOS-CHAVE:\n${card.points.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
          history.length ? `PERGUNTAS DAS ÚLTIMAS REVISÕES:\n${history.join('\n')}` : 'PERGUNTAS DAS ÚLTIMAS REVISÕES: nenhuma',
        ].join('\n\n'),
      },
    ],
  });
  const parsed = response.parsed_output as GeneratedQuestions | null;
  const valid =
    parsed &&
    parsed.open.trim() &&
    parsed.choices.length >= 2 &&
    parsed.choices.slice(0, 2).every((q) => q.options.length === 4 && q.correct >= 0 && q.correct < 4);
  if (response.stop_reason === 'refusal' || !valid) throw new StudyError('Não consegui gerar as perguntas. Tente de novo.', 502);
  // O modelo tende a pôr a certa sempre na mesma posição: embaralho aqui.
  return { choices: parsed.choices.slice(0, 2).map(shuffleChoice), open: parsed.open.trim() };
}

function shuffleChoice(q: ChoiceQuestion): ChoiceQuestion {
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), correct: order.indexOf(q.correct) };
}

// ── Sessões em memória (uma instância só, como o rate limit) ─────────────────

/** Tempos medidos no navegador; nulos quando não vieram. */
export interface AnswerTiming {
  choiceMs: number | null;
  thinkMs: number | null;
}

interface SessionCard {
  card: StudyCard;
  questions: GeneratedQuestions;
  isNew: boolean;
  level: QuestionLevel;
  timing?: AnswerTiming;
  graded?: GradeResult;
  rated?: boolean;
}

interface Session {
  id: string;
  createdAt: number;
  cards: Map<string, SessionCard>;
}

const SESSION_TTL_MS = 3 * 60 * 60 * 1000;
const sessions = new Map<string, Session>();

function pruneSessions(now = Date.now()) {
  for (const [id, s] of sessions) if (now - s.createdAt > SESSION_TTL_MS) sessions.delete(id);
}

function getSessionCard(sessionId: string, cardId: string): SessionCard {
  const entry = sessions.get(sessionId)?.cards.get(cardId);
  if (!entry) throw new StudyError('Esta sessão expirou. Comece uma nova.', 410);
  return entry;
}

export interface SessionCardView {
  id: string;
  title: string;
  topic: string;
  isNew: boolean;
  /** Dificuldade das perguntas: o meu nível na área do card. */
  levelLabel: string;
  choices: Array<{ question: string; options: string[] }>;
  open: string;
}

export interface SessionView {
  sessionId: string | null;
  /** Nome da trilha estudada, para o título da sessão. */
  label: string;
  cards: SessionCardView[];
  leftAfterThis: number;
  nextDate: string | null;
}

/** Escolhe os cards (vencidos primeiro, novos completando) e gera as perguntas. */
export async function startSession(page: string, early = false): Promise<SessionView> {
  pruneSessions();
  const [states, cards, levels] = await Promise.all([loadStates(), allCards(), levelReport()]);
  const now = noon(todayIso());
  const inScope = cards.filter((c) => page === 'all' || c.page === page);
  if (!inScope.length) throw new StudyError('Esta trilha não tem cards.', 404);
  const label = page === 'all' ? 'tudo o que vence hoje' : trackTopic(page, cards);

  const due = inScope
    .filter((c) => states.has(c.id) && states.get(c.id)!.due <= now)
    .sort((a, b) => scheduler.retrievability(states.get(a.id)!, now) - scheduler.retrievability(states.get(b.id)!, now));
  const fresh = inScope.filter((c) => !states.has(c.id));
  // "Revisar antes": sem nada vencido nem novo, traz os que vencem primeiro.
  const ahead = early
    ? inScope
        .filter((c) => states.has(c.id) && states.get(c.id)!.due > now)
        .sort((a, b) => states.get(a.id)!.due.getTime() - states.get(b.id)!.due.getTime())
    : [];
  const pool_ = [...due, ...fresh, ...ahead];

  const upcoming = inScope
    .map((c) => states.get(c.id)?.due)
    .filter((d): d is Date => !!d && d > now)
    .sort((a, b) => a.getTime() - b.getTime());
  const nextDate = upcoming.length ? dayOf(upcoming[0]) : null;

  const picked = interleave(pool_.slice(0, SESSION_SIZE));
  if (!picked.length) return { sessionId: null, label, cards: [], leftAfterThis: 0, nextDate };

  const levelOf = (c: StudyCard) => questionLevelFor(levels, areaOf(c));
  const histories = await loadHistories(picked.map((c) => c.id));
  const generated = await Promise.all(picked.map((c) => generateQuestions(c, histories.get(c.id) ?? [], levelOf(c))));

  const session: Session = { id: randomUUID(), createdAt: Date.now(), cards: new Map() };
  picked.forEach((card, i) => session.cards.set(card.id, { card, questions: generated[i], isNew: !states.has(card.id), level: levelOf(card) }));
  sessions.set(session.id, session);

  return {
    sessionId: session.id,
    label,
    cards: picked.map((card, i) => ({
      id: card.id,
      title: card.title,
      topic: card.topic,
      isNew: !states.has(card.id),
      levelLabel: LEVEL_LABEL[levelOf(card)],
      choices: generated[i].choices.map(({ question, options }) => ({ question, options })),
      open: generated[i].open,
    })),
    leftAfterThis: pool_.length - picked.length,
    nextDate,
  };
}

/** Evita dois cards do mesmo assunto seguidos quando dá. */
function interleave(cards: StudyCard[]): StudyCard[] {
  const left = [...cards];
  const out: StudyCard[] = [];
  while (left.length) {
    const i = left.findIndex((c) => !out.length || c.topic !== out[out.length - 1].topic);
    out.push(left.splice(i === -1 ? 0 : i, 1)[0]);
  }
  return out;
}

async function loadHistories(cardIds: string[]): Promise<Map<string, string[]>> {
  const { rows } = await requirePool().query<{ card_id: string; questions: { choices: ChoiceQuestion[]; open: string }; answers: { choicesCorrect: boolean[]; openPassed: boolean } }>(
    `SELECT card_id, questions, answers FROM (
       SELECT card_id, questions, answers, row_number() OVER (PARTITION BY card_id ORDER BY created_at DESC) AS n
         FROM study.reviews WHERE card_id = ANY($1)
     ) r WHERE n <= 3`,
    [cardIds]
  );
  const out = new Map<string, string[]>();
  for (const r of rows) {
    const lines = out.get(r.card_id) ?? [];
    r.questions.choices.forEach((q, i) => lines.push(`- ${q.question} (${r.answers.choicesCorrect?.[i] ? 'acertou' : 'errou'})`));
    lines.push(`- ${r.questions.open} (${r.answers.openPassed ? 'acertou' : 'errou'})`);
    out.set(r.card_id, lines);
  }
  return out;
}

// ── Correção ────────────────────────────────────────────────────────────────

export interface QuestionResult {
  kind: 'choice' | 'open';
  question: string;
  correct: boolean;
  yourAnswer: string;
  feedback: string;
  couldAdd: string;
  modelAnswer: string;
  /** Múltipla escolha: as alternativas e a certa, para a rodada "Tentar de novo". */
  options?: string[];
  correctIndex?: number;
  /** Aberta: a resposta modelo com um termo-chave em lacuna ("____") para completar. */
  cloze?: Cloze | null;
}

export interface Cloze {
  text: string;
  answers: string[];
}

export interface GradeResult {
  cardId: string;
  title: string;
  results: QuestionResult[];
  correctCount: number;
  suggested: RatingName;
  daysIfRated: Record<RatingName, number>;
  source: string;
  /** Senioridade que a resposta aberta mostrou. */
  shown: ShownLevel;
}

export interface ShownLevel {
  level: Level;
  label: string;
  reason: string;
  nextStep: string;
}

const OPEN_SCHEMA = {
  type: 'object',
  properties: {
    passed: { type: 'boolean' },
    feedback: { type: 'string' },
    couldAdd: { type: 'string' },
    modelAnswer: { type: 'string' },
    shownLevel: { type: 'string', enum: [...LEVELS] },
    levelReason: { type: 'string' },
    nextStep: { type: 'string' },
    cloze: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        answers: { type: 'array', items: { type: 'string' } },
      },
      required: ['text', 'answers'],
      additionalProperties: false,
    },
  },
  required: ['passed', 'feedback', 'couldAdd', 'modelAnswer', 'shownLevel', 'levelReason', 'nextStep', 'cloze'],
  additionalProperties: false,
} as const;

const OPEN_SYSTEM = [
  'Você corrige uma resposta aberta de revisão de estudo, em português do Brasil, contra os pontos-chave de um conceito.',
  'passed: true quando a ideia central está certa (o que o conceito resolve e como). Um detalhe que faltou não reprova.',
  'Resposta vazia, "não sei", errada na ideia central ou que só repete a pergunta: passed false.',
  'feedback: se passou, uma frase dizendo a ideia central que a pessoa acertou; se não, uma frase completa dizendo o que ela não disse ou errou (ex.: "Você não disse o que o servidor faz quando a mesma chave chega de novo").',
  'couldAdd: um detalhe dos pontos-chave que faltou e enriqueceria a resposta, começando com "Você poderia acrescentar"; vazio se não faltou nada relevante.',
  'modelAnswer: 2 a 3 frases, como a pessoa diria numa entrevista.',
  'cloze.text: a modelAnswer idêntica, com UM termo-chave do conceito (uma ou duas palavras, o que mais importa lembrar) trocado por "____", exatamente uma vez. Escolha um termo que não apareça em nenhum outro ponto do texto, para a frase não entregar a resposta.',
  'cloze.answers: o termo retirado e até 3 variações que também valem (sigla, sinônimo, singular/plural), sem pontuação.',
  LEVEL_RUBRIC,
  'passed e shownLevel combinam: passed false é sempre iniciante, e passed true é no mínimo junior.',
  'Fale com a pessoa (você), sem elogios nem rodeios.',
].join('\n');

export async function gradeOpen(card: StudyCard, question: string, answer: string) {
  if (!claudeClient) throw new StudyError('A chave da Anthropic não está configurada.', 503);
  const response = await claudeClient.beta.messages.parse({
    model: LARGE_MODEL,
    max_tokens: 3000,
    output_config: { effort: 'low', format: betaJSONSchemaOutputFormat(OPEN_SCHEMA) },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: OPEN_SYSTEM,
    messages: [
      {
        role: 'user',
        content: [
          `CONCEITO: ${card.title}`,
          `PONTOS-CHAVE:\n${card.points.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
          `PERGUNTA: ${question}`,
          `RESPOSTA DA PESSOA:\n${answer.trim() || '(em branco)'}`,
        ].join('\n\n'),
      },
    ],
  });
  const parsed = response.parsed_output as
    | {
        passed: boolean;
        feedback: string;
        couldAdd: string;
        modelAnswer: string;
        shownLevel: Level;
        levelReason: string;
        nextStep: string;
        cloze: Cloze;
      }
    | null;
  if (response.stop_reason === 'refusal' || !parsed) throw new StudyError('Não consegui corrigir a resposta. Tente de novo.', 502);
  // As duas notas precisam contar a mesma história, mesmo se o modelo escorregar.
  const level: Level = !parsed.passed ? 'iniciante' : parsed.shownLevel === 'iniciante' ? 'junior' : parsed.shownLevel;
  const shown: ShownLevel = { level, label: LEVEL_LABEL[level], reason: parsed.levelReason.trim(), nextStep: parsed.nextStep.trim() };
  return { ...parsed, shown, cloze: checkCloze(parsed.cloze, parsed.modelAnswer) };
}

/**
 * A lacuna só serve se aparecer uma vez e tiver resposta. Se o modelo errar o
 * formato, tenta recortar o termo da resposta modelo; senão, fica sem lacuna.
 */
function checkCloze(cloze: Cloze | undefined, modelAnswer: string): Cloze | null {
  const answers = (cloze?.answers ?? []).map((a) => a.trim()).filter(Boolean).slice(0, 4);
  if (!answers.length) return null;
  if (cloze && cloze.text.split('____').length === 2) return { text: cloze.text, answers };
  const at = modelAnswer.toLowerCase().indexOf(answers[0].toLowerCase());
  if (at < 0) return null;
  return { text: modelAnswer.slice(0, at) + '____' + modelAnswer.slice(at + answers[0].length), answers };
}

export async function gradeCard(
  sessionId: string,
  cardId: string,
  choiceAnswers: number[],
  openAnswer: string,
  timing: AnswerTiming
): Promise<GradeResult> {
  const entry = getSessionCard(sessionId, cardId);
  if (entry.graded) return entry.graded;
  const { card, questions } = entry;
  entry.timing = timing;

  const results: QuestionResult[] = questions.choices.map((q, i) => {
    const picked = choiceAnswers[i];
    const correct = picked === q.correct;
    return {
      kind: 'choice',
      question: q.question,
      correct,
      yourAnswer: q.options[picked] ?? '(sem resposta)',
      feedback: correct ? 'Certo.' : `A correta era: ${q.options[q.correct]}.`,
      couldAdd: '',
      modelAnswer: q.explanation,
      options: q.options,
      correctIndex: q.correct,
    };
  });

  const open = await gradeOpen(card, questions.open, openAnswer.slice(0, 4000));
  results.push({
    kind: 'open',
    question: questions.open,
    correct: open.passed,
    yourAnswer: openAnswer.trim() || '(em branco)',
    feedback: open.feedback,
    couldAdd: open.couldAdd,
    modelAnswer: open.modelAnswer,
    cloze: open.cloze,
  });

  const correctCount = results.filter((r) => r.correct).length;
  const states = await loadStates();
  entry.graded = {
    cardId,
    title: card.title,
    results,
    correctCount,
    // Regra da Skill: qualquer erro é "Again"; tudo certo sugere "Good". "Easy" é a pessoa quem diz.
    suggested: correctCount === results.length ? 'good' : 'again',
    daysIfRated: daysIfRated(states.get(cardId)),
    source: card.source,
    shown: open.shown,
  };
  return entry.graded;
}

export interface RateResult {
  cardId: string;
  rating: RatingName;
  nextDate: string;
  inDays: number;
  xp: number;
  struggling: boolean;
  /** O nível na área do card, antes e depois desta resposta. */
  level: { areaLabel: string; before: LevelStanding | null; after: LevelStanding };
}

export async function rateCard(sessionId: string, cardId: string, rating: RatingName): Promise<RateResult> {
  const entry = getSessionCard(sessionId, cardId);
  if (!entry.graded) throw new StudyError('Responda as perguntas antes de dar a nota.');
  if (entry.rated) throw new StudyError('Este card já foi avaliado nesta sessão.', 409);
  const grade = RATINGS[rating];
  if (!grade) throw new StudyError('Nota inválida.');

  const db = requirePool();
  const today = todayIso();
  const states = await loadStates();
  const current = states.get(cardId) ?? createEmptyCard(noon(today));
  const next = scheduler.next(current, noon(today), grade).card;
  const xp = entry.graded.correctCount * XP_PER_CORRECT + XP_PER_CARD;

  const area = areaOf(entry.card);
  const standing = async () => (await levelReport()).areas.find((a) => a.area === area)?.standing ?? null;
  const before = await standing();
  const choiceResults = entry.graded.results.filter((r) => r.kind === 'choice');
  const openResult = entry.graded.results.find((r) => r.kind === 'open');

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO study.card_state (card_id, fsrs, due, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (card_id) DO UPDATE SET fsrs = EXCLUDED.fsrs, due = EXCLUDED.due, updated_at = now()`,
      [cardId, JSON.stringify(next), next.due]
    );
    await client.query(
      `INSERT INTO study.reviews (card_id, page, topic, questions, answers, correct, rating, next_due, xp)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        cardId,
        entry.card.page,
        entry.card.topic,
        JSON.stringify(entry.questions),
        JSON.stringify({
          choicesCorrect: choiceResults.map((r) => r.correct),
          openPassed: openResult?.correct ?? false,
          open: openResult?.yourAnswer ?? '',
        }),
        entry.graded.correctCount,
        rating,
        next.due,
        xp,
      ]
    );
    await insertEvidence(client, {
      kind: 'review',
      area,
      cardId,
      question: entry.questions.open,
      answer: openResult?.yourAnswer ?? '',
      questionLevel: entry.level,
      shownLevel: entry.graded.shown.level,
      choicesCorrect: choiceResults.filter((r) => r.correct).length,
      choicesTotal: choiceResults.length,
      choiceMs: entry.timing?.choiceMs ?? null,
      thinkMs: entry.timing?.thinkMs ?? null,
      reason: entry.graded.shown.reason,
      nextStep: entry.graded.shown.nextStep,
    });
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  entry.rated = true;

  const after = (await standing())!;
  const { rows } = await db.query<{ rating: string }>(
    'SELECT rating FROM study.reviews WHERE card_id = $1 ORDER BY created_at DESC LIMIT 4',
    [cardId]
  );
  return {
    cardId,
    rating,
    nextDate: dayOf(next.due),
    inDays: daysBetween(today, dayOf(next.due)),
    xp,
    struggling: rows.filter((r) => r.rating === 'again').length >= STRUGGLING,
    level: { areaLabel: AREA_LABEL[area], before, after },
  };
}

// ── Desempenho ──────────────────────────────────────────────────────────────

export interface StudyStats {
  totals: { xp: number; reviews: number; questions: number; correct: number; streak: number; studiedToday: boolean };
  cards: { total: number; new: number; due: number; learned: number };
  pages: Array<{
    page: string;
    topic: string;
    label: string;
    total: number;
    started: number;
    due: number;
    accuracy: number | null;
    recall: number | null;
  }>;
  days: Array<{ day: string; reviews: number; xp: number; correct: number; questions: number }>;
  recent: Array<{ at: string; cardId: string; title: string; page: string; pageLabel: string; correct: number; rating: RatingName; nextDate: string }>;
  dueToday: number;
}

export async function studyStats(): Promise<StudyStats> {
  const db = requirePool();
  const [states, allStudyCards] = await Promise.all([loadStates(), allCards()]);
  const today = todayIso();
  const now = noon(today);

  const [totals, perPage, perDay, recent, days] = await Promise.all([
    db.query<{ xp: string; reviews: string; correct: string }>(
      'SELECT coalesce(sum(xp), 0) AS xp, count(*) AS reviews, coalesce(sum(correct), 0) AS correct FROM study.reviews'
    ),
    db.query<{ page: string; correct: string; reviews: string }>(
      'SELECT page, sum(correct) AS correct, count(*) AS reviews FROM study.reviews GROUP BY page'
    ),
    db.query<{ day: string; reviews: string; xp: string; correct: string }>(
      `SELECT to_char(created_at AT TIME ZONE '${TIME_ZONE}', 'YYYY-MM-DD') AS day,
              count(*) AS reviews, sum(xp) AS xp, sum(correct) AS correct
         FROM study.reviews
        WHERE created_at > now() - interval '15 days'
        GROUP BY 1`
    ),
    db.query<{ created_at: Date; card_id: string; page: string; correct: number; rating: RatingName; next_due: Date }>(
      'SELECT created_at, card_id, page, correct, rating, next_due FROM study.reviews ORDER BY created_at DESC LIMIT 12'
    ),
    db.query<{ day: string }>(
      `SELECT DISTINCT to_char(created_at AT TIME ZONE '${TIME_ZONE}', 'YYYY-MM-DD') AS day FROM study.reviews ORDER BY 1 DESC LIMIT 400`
    ),
  ]);

  // Sequência: dias seguidos com estudo, contando de hoje (ou de ontem, se hoje ainda não estudou).
  const studiedDays = new Set(days.rows.map((r) => r.day));
  const studiedToday = studiedDays.has(today);
  let streak = 0;
  for (let d = studiedToday ? 0 : 1; ; d++) {
    const iso = dayOf(new Date(now.getTime() - d * 86_400_000));
    if (!studiedDays.has(iso)) break;
    streak++;
  }

  const byDay = new Map(perDay.rows.map((r) => [r.day, r]));
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const iso = dayOf(new Date(now.getTime() - (13 - i) * 86_400_000));
    const r = byDay.get(iso);
    return {
      day: iso,
      reviews: Number(r?.reviews ?? 0),
      xp: Number(r?.xp ?? 0),
      correct: Number(r?.correct ?? 0),
      questions: Number(r?.reviews ?? 0) * 3,
    };
  });

  const pageAccuracy = new Map(perPage.rows.map((r) => [r.page, Number(r.correct) / (Number(r.reviews) * 3)]));
  const isDue = (c: StudyCard) => states.has(c.id) && states.get(c.id)!.due <= now;
  // Trilhas fixas na ordem do catálogo, depois as do mentor na ordem em que foram criadas.
  const tracks = [...new Set([...Object.keys(PAGE_TOPICS), ...allStudyCards.map((c) => c.page)])];
  const pages = tracks.map((page) => {
    const cards = allStudyCards.filter((c) => c.page === page);
    const started = cards.filter((c) => states.has(c.id));
    const recalls = started.map((c) => scheduler.retrievability(states.get(c.id)!, now));
    return {
      page,
      topic: trackTopic(page, allStudyCards),
      label: trackLabel(page),
      total: cards.length,
      started: started.length,
      due: cards.filter(isDue).length,
      accuracy: pageAccuracy.has(page) ? pageAccuracy.get(page)! : null,
      recall: recalls.length ? recalls.reduce((a, b) => a + b, 0) / recalls.length : null,
    };
  });

  const reviews = Number(totals.rows[0].reviews);
  const dueCount = allStudyCards.filter(isDue).length;
  const titles = new Map(allStudyCards.map((c) => [c.id, c.title]));
  return {
    totals: {
      xp: Number(totals.rows[0].xp),
      reviews,
      questions: reviews * 3,
      correct: Number(totals.rows[0].correct),
      streak,
      studiedToday,
    },
    cards: {
      total: allStudyCards.length,
      new: allStudyCards.filter((c) => !states.has(c.id)).length,
      due: dueCount,
      learned: allStudyCards.filter((c) => states.has(c.id) && !isDue(c)).length,
    },
    pages,
    days: last14,
    recent: recent.rows.map((r) => ({
      at: r.created_at.toISOString(),
      cardId: r.card_id,
      title: titles.get(r.card_id) ?? '(card removido)',
      page: r.page,
      pageLabel: trackTopic(r.page, allStudyCards),
      correct: r.correct,
      rating: r.rating,
      nextDate: dayOf(r.next_due),
    })),
    dueToday: dueCount,
  };
}
