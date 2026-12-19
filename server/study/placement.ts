/**
 * Teste de nivelamento: a primeira rodada, que descobre de onde eu parto.
 *
 * Para cada área técnica, sorteia um conceito e faz uma pergunta rápida de nível
 * pleno e uma aberta: de sênior se acertei a rápida, de pleno se errei. Termina
 * com uma pergunta de experiência, como na entrevista com o gestor.
 *
 * Nada é corrigido na tela durante o teste. A correção de cada aberta começa
 * assim que ela chega, em segundo plano, para o resultado não demorar no fim.
 * Dá para terminar antes: só as áreas respondidas contam.
 */
import { randomInt, randomUUID } from 'node:crypto';
import type { StudyCard } from './cards';
import { StudyError, requirePool } from './db';
import { generateQuestions, gradeOpen, type ChoiceQuestion, type ShownLevel } from './engine';
import { AREA_LABEL, CORE_AREAS, LEVEL_LABEL, areaOf, insertEvidence, levelReport, type Area, type Evidence, type LevelReport } from './levels';
import { allCards, drillAnswer } from './mentor';

const TTL_MS = 3 * 60 * 60 * 1000;

const EXPERIENCE_QUESTIONS = [
  'Conte um projeto de IA ou automação que você levou da ideia até o uso real. Qual era o problema, o que você decidiu e qual foi o resultado?',
  'Conte uma decisão técnica difícil de que você participou. Quais eram as alternativas e por que vocês escolheram aquela?',
  'Conte uma vez em que um projeto deu errado ou atrasou. O que você fez e o que mudou depois?',
];

interface AreaBlock {
  area: Area;
  card: StudyCard;
  choice: ChoiceQuestion;
  plenoOpen: string;
  /** Gerada enquanto as primeiras perguntas são respondidas; se falhar, vale a de pleno. */
  seniorOpen: Promise<string>;
}

interface Placement {
  createdAt: number;
  blocks: AreaBlock[];
  experience: string;
  /** Posição da próxima pergunta: 2 por área e a de experiência no fim. */
  index: number;
  picked: Map<number, { correct: boolean; ms: number | null }>;
  /** Correções em andamento; nula quando a correção falhou. */
  grading: Array<Promise<Evidence | null>>;
  finished?: Promise<PlacementResult>;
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
  /** Respostas que o corretor não conseguiu avaliar; não contam para o nível. */
  failed: number;
}

const placements = new Map<string, Placement>();

/** A aberta sobe para sênior quando a pergunta rápida da área foi acertada. */
const openOf = (p: Placement, at: number) => (p.picked.get(at)?.correct ? p.blocks[at].seniorOpen : p.blocks[at].plenoOpen);

async function questionAt(p: Placement): Promise<PlacementQuestion | null> {
  const total = p.blocks.length * 2 + 1;
  if (p.index >= total) return null;
  if (p.index === total - 1) {
    return { index: p.index, total, areaLabel: AREA_LABEL.entrevista, kind: 'open', question: p.experience, options: [] };
  }
  const at = Math.floor(p.index / 2);
  const block = p.blocks[at];
  const base = { index: p.index, total, areaLabel: AREA_LABEL[block.area] };
  return p.index % 2 === 0
    ? { ...base, kind: 'choice', question: block.choice.question, options: block.choice.options }
    : { ...base, kind: 'open', question: await openOf(p, at), options: [] };
}

function getPlacement(id: string): Placement {
  const found = placements.get(id);
  if (!found) throw new StudyError('Este teste expirou. Comece um novo.', 410);
  return found;
}

export async function startPlacement(): Promise<{ id: string; question: PlacementQuestion }> {
  const now = Date.now();
  for (const [key, p] of placements) if (now - p.createdAt > TTL_MS) placements.delete(key);

  const [cards, { rows }] = await Promise.all([
    allCards(),
    requirePool().query<{ card_id: string }>(`SELECT DISTINCT card_id FROM study.evidence WHERE kind = 'placement' AND card_id IS NOT NULL`),
  ]);
  // Quem refaz o teste recebe conceitos que ainda não caíram nele.
  const used = new Set(rows.map((r) => r.card_id));
  // Em duas levas de 6: a conta tem limite de chamadas simultâneas ao modelo.
  const picked = await Promise.all(
    CORE_AREAS.map(async (area) => {
      const all = cards.filter((c) => areaOf(c) === area);
      const fresh = all.filter((c) => !used.has(c.id));
      const options = fresh.length ? fresh : all;
      const card = options[randomInt(options.length)];
      const { choices, open } = await generateQuestions(card, [], 'pleno');
      return { area, card, choice: choices[0], plenoOpen: open };
    })
  );
  const blocks = picked.map(
    (b): AreaBlock => ({
      ...b,
      seniorOpen: generateQuestions(b.card, [], 'senior').then(
        (q) => q.open,
        () => b.plenoOpen
      ),
    })
  );
  const placement: Placement = {
    createdAt: now,
    blocks,
    experience: EXPERIENCE_QUESTIONS[randomInt(EXPERIENCE_QUESTIONS.length)],
    index: 0,
    picked: new Map(),
    grading: [],
  };
  const id = randomUUID();
  placements.set(id, placement);
  return { id, question: (await questionAt(placement))! };
}

export interface PlacementAnswer {
  choice: number | null;
  open: string;
  ms: number | null;
  thinkMs: number | null;
}

/** Guarda a resposta e devolve a próxima pergunta (nula no fim). `index` evita contar um envio repetido duas vezes. */
export async function answerPlacement(id: string, index: number, answer: PlacementAnswer): Promise<{ question: PlacementQuestion | null }> {
  const p = getPlacement(id);
  if (p.finished) throw new StudyError('Este teste já terminou.', 409);
  const current = await questionAt(p);
  if (!current || index !== p.index) return { question: current };

  if (current.kind === 'choice') {
    const at = index / 2;
    p.picked.set(at, { correct: answer.choice === p.blocks[at].choice.correct, ms: answer.ms });
  } else {
    const isExperience = index === current.total - 1;
    const grading = isExperience ? gradeExperience(p.experience, answer) : gradeArea(p, (index - 1) / 2, current.question, answer);
    p.grading.push(
      grading.catch((error) => {
        console.error('Teste de nivelamento:', (error as Error).message);
        return null;
      })
    );
  }
  p.index++;
  return { question: await questionAt(p) };
}

async function gradeArea(p: Placement, at: number, question: string, answer: PlacementAnswer): Promise<Evidence> {
  const { area, card } = p.blocks[at];
  const picked = p.picked.get(at)!;
  const { shown } = await gradeOpen(card, question, answer.open);
  return {
    kind: 'placement',
    area,
    cardId: card.id,
    question,
    answer: answer.open,
    // A pergunta rápida do teste é sempre de pleno, mesmo quando a aberta é de sênior.
    questionLevel: 'pleno',
    shownLevel: shown.level,
    choicesCorrect: picked.correct ? 1 : 0,
    choicesTotal: 1,
    choiceMs: picked.ms,
    thinkMs: answer.thinkMs,
    reason: shown.reason,
    nextStep: shown.nextStep,
  };
}

async function gradeExperience(question: string, answer: PlacementAnswer): Promise<Evidence> {
  const { shown } = await drillAnswer({ question, answer: answer.open, jobId: null, count: false });
  return {
    kind: 'placement',
    area: 'entrevista',
    cardId: null,
    question,
    answer: answer.open,
    questionLevel: null,
    shownLevel: shown.level,
    choicesCorrect: 0,
    choicesTotal: 0,
    choiceMs: null,
    // Lembrar de um caso leva tempo: a velocidade não conta aqui.
    thinkMs: null,
    reason: shown.reason,
    nextStep: shown.nextStep,
  };
}

/** Espera as correções, grava as evidências e devolve o nível. Repetir a chamada devolve o mesmo resultado. */
export async function finishPlacement(id: string): Promise<PlacementResult> {
  const p = getPlacement(id);
  if (!p.grading.length) throw new StudyError('Responda pelo menos uma pergunta aberta para ver o nível.');
  p.finished ??= saveResult(p);
  return p.finished;
}

async function saveResult(p: Placement): Promise<PlacementResult> {
  const graded = await Promise.all(p.grading);
  const evidence = graded.filter((e): e is Evidence => e !== null);
  if (!evidence.length) throw new StudyError('Não consegui corrigir as respostas. Comece um novo teste.', 502);
  const client = await requirePool().connect();
  try {
    await client.query('BEGIN');
    for (const e of evidence) await insertEvidence(client, e);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return {
    report: await levelReport(),
    answers: evidence.map((e) => ({
      areaLabel: AREA_LABEL[e.area],
      question: e.question,
      answer: e.answer.trim() || '(em branco)',
      choiceCorrect: e.choicesTotal ? e.choicesCorrect > 0 : null,
      shown: { level: e.shownLevel, label: LEVEL_LABEL[e.shownLevel], reason: e.reason, nextStep: e.nextStep },
    })),
    failed: graded.length - evidence.length,
  };
}
