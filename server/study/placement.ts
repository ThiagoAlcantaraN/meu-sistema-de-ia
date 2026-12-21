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
 *
 * Tudo fica no banco (study.placements e study.placement_answers): um F5, um
 * reinício do servidor ou um deploy no meio do teste não apagam nada. O que
 * estava sendo gerado ou corrigido quando o servidor caiu é refeito na hora em
 * que faz falta.
 */
import { randomInt, randomUUID } from 'node:crypto';
import type { StudyCard } from './cards';
import { StudyError, requirePool } from './db';
import { generateQuestions, gradeOpen, type ChoiceQuestion, type ShownLevel } from './engine';
import { AREA_LABEL, CORE_AREAS, LEVEL_LABEL, areaOf, insertEvidence, levelReport, type Area, type Evidence, type LevelReport } from './levels';
import { allCards, drillAnswer } from './mentor';

/** Um teste aberto há mais tempo que isso não é retomado. */
const RESUME_DAYS = 3;

const EXPERIENCE_QUESTIONS = [
  'Conte um projeto de IA ou automação que você levou da ideia até o uso real. Qual era o problema, o que você decidiu e qual foi o resultado?',
  'Conte uma decisão técnica difícil de que você participou. Quais eram as alternativas e por que vocês escolheram aquela?',
  'Conte uma vez em que um projeto deu errado ou atrasou. O que você fez e o que mudou depois?',
];

interface BlockState {
  area: Area;
  cardId: string;
  choice: ChoiceQuestion;
  plenoOpen: string;
  /** Gerada enquanto as primeiras perguntas são respondidas; nula até ficar pronta. */
  seniorOpen: string | null;
}

interface PlacementState {
  blocks: BlockState[];
  experience: string;
  /** Posição da próxima pergunta: 2 por área e a de experiência no fim. */
  index: number;
  /** Alternativa de cada área, pela posição do bloco. `unknown`: a pessoa disse que não sabe. */
  picked: Record<string, { correct: boolean; ms: number | null; unknown?: boolean }>;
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

export interface PlacementAnswer {
  /** Nula: a pessoa disse que não sabe. */
  choice: number | null;
  open: string;
  ms: number | null;
  thinkMs: number | null;
}

// Em memória só o trabalho em andamento neste processo; o estado está no banco.
const seniorJobs = new Map<string, Promise<string>>();
const gradingJobs = new Map<string, Promise<void>>();
const finishing = new Map<string, Promise<PlacementResult>>();

const totalOf = (s: PlacementState) => s.blocks.length * 2 + 1;

async function cardById(id: string): Promise<StudyCard> {
  const card = (await allCards()).find((c) => c.id === id);
  if (!card) throw new StudyError('O conceito desta pergunta não existe mais.', 409);
  return card;
}

async function load(id: string): Promise<{ state: PlacementState; status: string; result: PlacementResult | null }> {
  const { rows } = await requirePool().query<{ state: PlacementState; status: string; result: PlacementResult | null }>(
    'SELECT state, status, result FROM study.placements WHERE id = $1',
    [id]
  );
  if (!rows[0] || rows[0].status === 'abandoned') throw new StudyError('Este teste não existe mais. Comece um novo.', 410);
  return rows[0];
}

/** A aberta de sênior: a pronta, a que está sendo gerada, ou gera agora (o servidor reiniciou no meio). */
function seniorOpen(id: string, at: number, block: BlockState): Promise<string> {
  if (block.seniorOpen) return Promise.resolve(block.seniorOpen);
  const key = `${id}:${at}`;
  const running = seniorJobs.get(key);
  if (running) return running;
  const job = cardById(block.cardId)
    .then((card) => generateQuestions(card, [], 'senior'))
    .then((q) => q.open)
    // Sem a de sênior, vale a de pleno. Fica gravada também, para a pergunta não mudar depois.
    .catch(() => block.plenoOpen)
    .then(async (text) => {
      await requirePool().query(`UPDATE study.placements SET state = jsonb_set(state, $2, to_jsonb($3::text)) WHERE id = $1`, [
        id,
        `{blocks,${at},seniorOpen}`,
        text,
      ]);
      return text;
    })
    .finally(() => seniorJobs.delete(key));
  seniorJobs.set(key, job);
  return job;
}

async function questionAt(id: string, s: PlacementState): Promise<PlacementQuestion | null> {
  const total = totalOf(s);
  if (s.index >= total) return null;
  if (s.index === total - 1) {
    return { index: s.index, total, areaLabel: AREA_LABEL.entrevista, kind: 'open', question: s.experience, options: [] };
  }
  const at = Math.floor(s.index / 2);
  const block = s.blocks[at];
  const base = { index: s.index, total, areaLabel: AREA_LABEL[block.area] };
  if (s.index % 2 === 0) return { ...base, kind: 'choice', question: block.choice.question, options: block.choice.options };
  // A aberta sobe para sênior quando a pergunta rápida da área foi acertada.
  const question = s.picked[at]?.correct ? await seniorOpen(id, at, block) : block.plenoOpen;
  return { ...base, kind: 'open', question, options: [] };
}

export async function startPlacement(): Promise<{ id: string; question: PlacementQuestion }> {
  const db = requirePool();
  const [cards, { rows }] = await Promise.all([
    allCards(),
    db.query<{ card_id: string }>(`SELECT DISTINCT card_id FROM study.evidence WHERE kind = 'placement' AND card_id IS NOT NULL`),
  ]);
  // Quem refaz o teste recebe conceitos que ainda não caíram nele.
  const used = new Set(rows.map((r) => r.card_id));
  const blocks = await Promise.all(
    CORE_AREAS.map(async (area): Promise<BlockState> => {
      const all = cards.filter((c) => areaOf(c) === area);
      const fresh = all.filter((c) => !used.has(c.id));
      const options = fresh.length ? fresh : all;
      const card = options[randomInt(options.length)];
      const { choices, open } = await generateQuestions(card, [], 'pleno');
      return { area, cardId: card.id, choice: choices[0], plenoOpen: open, seniorOpen: null };
    })
  );
  const state: PlacementState = {
    blocks,
    experience: EXPERIENCE_QUESTIONS[randomInt(EXPERIENCE_QUESTIONS.length)],
    index: 0,
    picked: {},
  };
  const id = randomUUID();
  // Começar um novo deixa o anterior para trás.
  await db.query(`UPDATE study.placements SET status = 'abandoned' WHERE status = 'open'`);
  await db.query('INSERT INTO study.placements (id, state) VALUES ($1, $2)', [id, state]);
  blocks.forEach((block, at) => void seniorOpen(id, at, block));
  return { id, question: (await questionAt(id, state))! };
}

/** O teste que ficou pela metade, para continuar de onde parou. */
export async function currentPlacement(): Promise<{ id: string; question: PlacementQuestion | null; openCount: number } | null> {
  const { rows } = await requirePool().query<{ id: string; state: PlacementState; open_count: string }>(
    `SELECT p.id, p.state, (SELECT count(*) FROM study.placement_answers a WHERE a.placement_id = p.id) AS open_count
       FROM study.placements p
      WHERE p.status = 'open' AND p.created_at > now() - make_interval(days => $1)
      ORDER BY p.created_at DESC
      LIMIT 1`,
    [RESUME_DAYS]
  );
  const found = rows[0];
  if (!found) return null;
  return { id: found.id, question: await questionAt(found.id, found.state), openCount: Number(found.open_count) };
}

/** Grava a resposta e devolve a próxima pergunta (nula no fim). `index` evita contar um envio repetido duas vezes. */
export async function answerPlacement(id: string, index: number, answer: PlacementAnswer): Promise<{ question: PlacementQuestion | null }> {
  const { state, status } = await load(id);
  if (status !== 'open') throw new StudyError('Este teste já terminou.', 409);
  const current = await questionAt(id, state);
  if (!current || index !== state.index) return { question: current };

  const client = await requirePool().connect();
  try {
    await client.query('BEGIN');
    // Só avança se ninguém avançou antes (dois cliques, duas abas).
    const advanced = await client.query(
      `UPDATE study.placements SET state = jsonb_set(state, '{index}', to_jsonb($2::int + 1))
        WHERE id = $1 AND status = 'open' AND (state->>'index')::int = $2`,
      [id, index]
    );
    if (!advanced.rowCount) {
      await client.query('ROLLBACK');
      return { question: await questionAt(id, (await load(id)).state) };
    }
    if (current.kind === 'choice') {
      const at = index / 2;
      const picked = { correct: answer.choice !== null && answer.choice === state.blocks[at].choice.correct, ms: answer.ms, unknown: answer.choice === null };
      await client.query(`UPDATE study.placements SET state = jsonb_set(state, $2, $3) WHERE id = $1`, [id, `{picked,${at}}`, picked]);
      state.picked[at] = picked;
    } else {
      await client.query(
        `INSERT INTO study.placement_answers (placement_id, idx, question, answer, think_ms) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING`,
        [id, index, current.question, answer.open, answer.thinkMs]
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  if (current.kind === 'open') void grade(id, index);
  state.index++;
  return { question: await questionAt(id, state) };
}

/** Corrige uma resposta e grava a evidência; se já está sendo corrigida neste processo, espera essa. */
function grade(id: string, idx: number): Promise<void> {
  const key = `${id}:${idx}`;
  const running = gradingJobs.get(key);
  if (running) return running;
  const job = (async () => {
    const [{ state }, { rows }] = await Promise.all([
      load(id),
      requirePool().query<{ question: string; answer: string; think_ms: number | null }>(
        'SELECT question, answer, think_ms FROM study.placement_answers WHERE placement_id = $1 AND idx = $2',
        [id, idx]
      ),
    ]);
    const row = rows[0];
    if (!row) return;
    const evidence =
      idx === totalOf(state) - 1
        ? await gradeExperience(row.question, row.answer)
        : await gradeArea(state, (idx - 1) / 2, row.question, row.answer, row.think_ms);
    await requirePool().query('UPDATE study.placement_answers SET evidence = $3 WHERE placement_id = $1 AND idx = $2', [id, idx, evidence]);
  })()
    // Fica sem evidência: o fim do teste tenta de novo.
    .catch((error) => console.error('Teste de nivelamento:', (error as Error).message))
    .finally(() => gradingJobs.delete(key));
  gradingJobs.set(key, job);
  return job;
}

async function gradeArea(s: PlacementState, at: number, question: string, answer: string, thinkMs: number | null): Promise<Evidence> {
  const { area, cardId } = s.blocks[at];
  const picked = s.picked[at] ?? { correct: false, ms: null };
  const { shown } = await gradeOpen(await cardById(cardId), question, answer);
  return {
    kind: 'placement',
    area,
    cardId,
    question,
    answer,
    // A pergunta rápida do teste é sempre de pleno, mesmo quando a aberta é de sênior.
    questionLevel: 'pleno',
    shownLevel: shown.level,
    choicesCorrect: picked.correct ? 1 : 0,
    choicesTotal: 1,
    choiceMs: picked.ms,
    thinkMs,
    reason: shown.reason,
    nextStep: shown.nextStep,
  };
}

async function gradeExperience(question: string, answer: string): Promise<Evidence> {
  const { shown } = await drillAnswer({ question, answer, jobId: null, count: false });
  return {
    kind: 'placement',
    area: 'entrevista',
    cardId: null,
    question,
    answer,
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
export function finishPlacement(id: string): Promise<PlacementResult> {
  const running = finishing.get(id);
  if (running) return running;
  const job = saveResult(id).finally(() => finishing.delete(id));
  finishing.set(id, job);
  return job;
}

async function saveResult(id: string): Promise<PlacementResult> {
  const db = requirePool();
  const { status, result } = await load(id);
  if (status === 'finished' && result) return result;

  type Row = { idx: number; evidence: Evidence | null };
  const answers = async () =>
    (await db.query<Row>('SELECT idx, evidence FROM study.placement_answers WHERE placement_id = $1 ORDER BY idx', [id])).rows;
  if (status === 'open') {
    const before = await answers();
    if (!before.length) throw new StudyError('Responda pelo menos uma pergunta aberta para ver o nível.');
    // As que ainda não têm correção: a que está em andamento, ou uma nova (o servidor reiniciou, ou a anterior falhou).
    await Promise.all(before.filter((a) => !a.evidence).map((a) => grade(id, a.idx)));
  }
  const graded = await answers();
  const evidence = graded.map((a) => a.evidence).filter((e): e is Evidence => e !== null);
  if (!evidence.length) throw new StudyError('Não consegui corrigir as respostas agora. Tente de novo em instantes.', 502);

  if (status === 'open') {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      // Fecha e grava as evidências juntos: duas chamadas ao mesmo tempo não contam o teste duas vezes.
      const closed = await client.query(`UPDATE study.placements SET status = 'finished' WHERE id = $1 AND status = 'open'`, [id]);
      if (closed.rowCount) for (const e of evidence) await insertEvidence(client, e);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  // Depois do COMMIT: o nível já conta as evidências deste teste.
  const final: PlacementResult = {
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
  await db.query('UPDATE study.placements SET result = $2 WHERE id = $1', [id, final]);
  return final;
}
