/**
 * Mentor de carreira da área de estudo (privada).
 *
 * - Vagas: colo a descrição; o mentor compara com meu perfil, marca cada
 *   requisito como forte, parcial ou lacuna, prevê as perguntas e separa
 *   o que já está no treino do que é novo: só o novo vira card (trilha 'vaga:<id>').
 * - Entrevistas: colo a transcrição; o mentor faz o raio-x (notas por dimensão,
 *   trechos que custaram pontos com a resposta melhor, vícios), lista os temas
 *   perguntados e cria cards para os que ainda não treino (trilha 'entrevistas').
 * - Treino: respondo uma pergunta por escrito e ele corrige como entrevistador;
 *   a primeira tentativa, sem ver o roteiro, conta para o meu nível (levels.ts).
 * - Plano: junta perfil, desempenho, vagas e entrevistas num plano da semana.
 *
 * As análises de vaga e de entrevista demoram (o modelo grande lê muito texto),
 * então rodam em segundo plano: a linha nasce 'processing' e a tela consulta
 * até virar 'ready' ou 'error'. Assim nenhuma requisição fica minutos aberta.
 */
import type { DefenseQuestion } from './defense';
import { randomUUID } from 'node:crypto';
import { betaJSONSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { claudeClient } from '../ai/claudeClient';
import { LARGE_MODEL } from '../rag/askGraph';
import { PAGE_LABELS, PAGE_TOPICS, STUDY_CARDS, type StudyCard, type StudyPage } from './cards';
import { StudyError, requirePool } from './db';
import {
  AREAS,
  AREA_GUIDE,
  AREA_LABEL,
  LEVELS,
  LEVEL_LABEL,
  LEVEL_RUBRIC,
  insertEvidence,
  isArea,
  levelReport,
  levelText,
  type Area,
  type Level,
} from './levels';

export const INTERVIEW_TRACK = 'entrevistas';
export const jobTrack = (jobId: string) => `vaga:${jobId}`;
const STALE_MINUTES = 15;

// ── Cards criados pelo mentor ───────────────────────────────────────────────

interface CustomCardRow {
  id: string;
  track: string;
  title: string;
  points: string[];
  source: string;
  area: string | null;
  company: string | null;
  role: string | null;
}

export async function loadCustomCards(): Promise<StudyCard[]> {
  const { rows } = await requirePool().query<CustomCardRow>(
    `SELECT c.id, c.track, c.title, c.points, c.source, c.area, j.company, j.role
       FROM study.custom_cards c
       LEFT JOIN study.jobs j ON c.source_kind = 'job' AND j.id = c.source_id
      ORDER BY c.created_at, c.id`
  );
  return rows.map((r) => ({
    id: r.id,
    page: r.track,
    topic: r.track === INTERVIEW_TRACK ? 'Correções das entrevistas' : `Vaga: ${r.company ?? '?'}${r.role ? ` · ${r.role}` : ''}`,
    title: r.title,
    points: r.points,
    source: r.source,
    area: r.area,
  }));
}

/** Os cards fixos (telas e guia) mais os criados pelo mentor. */
export async function allCards(): Promise<StudyCard[]> {
  return [...STUDY_CARDS, ...(await loadCustomCards())];
}

/** Subtítulo de uma trilha na tabela de desempenho e na sessão. */
export function trackLabel(track: string): string {
  if (track in PAGE_LABELS) return PAGE_LABELS[track as StudyPage];
  if (track.startsWith('vaga:')) return 'Lacunas da vaga';
  if (track === INTERVIEW_TRACK) return 'O que errei nas entrevistas';
  return track;
}

/** Nome de uma trilha: o tema fixo ou o tema dos cards do mentor. */
export function trackTopic(track: string, cards: StudyCard[]): string {
  if (track in PAGE_TOPICS) return PAGE_TOPICS[track as StudyPage];
  return cards.find((c) => c.page === track)?.topic ?? track;
}

interface NewCard {
  title: string;
  points: string[];
  source: string;
  id?: string;
  area?: Area;
  /** Posição, na lista de requisitos ou de temas, do item que pediu este card. */
  covers?: number;
}

const CARD_ITEM = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    points: { type: 'array', items: { type: 'string' } },
    source: { type: 'string' },
    area: { type: 'string', enum: [...AREAS] },
    covers: { type: 'integer' },
  },
  required: ['title', 'points', 'source', 'area', 'covers'],
  additionalProperties: false,
} as const;

const titleKey = (title: string) =>
  title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Limpa os cards novos e tira os de título repetido, entre si ou com o catálogo. */
function cleanCards(cards: NewCard[] | undefined, max: number, kind: 'job' | 'interview', items: number, catalog: StudyCard[]): NewCard[] {
  const seen = new Set(catalog.map((c) => titleKey(c.title)));
  const isNew = (c: NewCard) => {
    const key = titleKey(c.title);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  return (cards ?? [])
    .map((c) => ({
      id: `${kind === 'job' ? 'v' : 'e'}-${randomUUID().slice(0, 8)}`,
      area: isArea(c.area) ? c.area : undefined,
      covers: c.covers !== undefined && c.covers >= 0 && c.covers < items ? c.covers : undefined,
      title: c.title.trim(),
      points: c.points.map((p) => p.trim()).filter(Boolean).slice(0, 5),
      source: /^https:\/\//.test(c.source.trim()) ? c.source.trim() : '',
    }))
    .filter((c) => c.title && c.points.length >= 2 && isNew(c))
    .slice(0, max);
}

/** Um requisito da vaga ou tema da entrevista: o que já treino nele e o que entrou de novo. */
export interface Coverage {
  status: 'known' | 'new' | 'none';
  cards: Array<{ title: string; isNew: boolean; studied: boolean }>;
}

async function loadCoverage() {
  const [cards, { rows }] = await Promise.all([allCards(), requirePool().query<{ card_id: string }>('SELECT card_id FROM study.card_state')]);
  const titles = new Map(cards.map((c) => [c.id, c.title]));
  const studied = new Set(rows.map((r) => r.card_id));
  return (items: Array<{ cardIds: string[] }>, newCards: NewCard[]): Coverage[] =>
    items.map((item, i) => {
      const known = item.cardIds.filter((id) => titles.has(id)).map((id) => ({ title: titles.get(id)!, isNew: false, studied: studied.has(id) }));
      const added = newCards.filter((c) => c.covers === i).map((c) => ({ title: c.title, isNew: true, studied: !!c.id && studied.has(c.id) }));
      return { status: added.length ? 'new' : known.length ? 'known' : 'none', cards: [...added, ...known] };
    });
}

async function catalogText(): Promise<{ text: string; ids: Set<string>; cards: StudyCard[] }> {
  const cards = await allCards();
  return {
    text: cards.map((c) => `${c.id} · ${c.topic} · ${c.title}`).join('\n'),
    ids: new Set(cards.map((c) => c.id)),
    cards,
  };
}

// ── Configurações: perfil e plano ───────────────────────────────────────────

async function getSetting<T>(key: string): Promise<{ value: T; updatedAt: string } | null> {
  const { rows } = await requirePool().query<{ value: T; updated_at: Date }>('SELECT value, updated_at FROM study.settings WHERE key = $1', [key]);
  return rows[0] ? { value: rows[0].value, updatedAt: rows[0].updated_at.toISOString() } : null;
}

async function setSetting(key: string, value: unknown) {
  await requirePool().query(
    `INSERT INTO study.settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, JSON.stringify(value)]
  );
}

export async function getProfile(): Promise<{ text: string; updatedAt: string | null }> {
  const saved = await getSetting<{ text: string }>('profile');
  return { text: saved?.value.text ?? '', updatedAt: saved?.updatedAt ?? null };
}

export async function saveProfile(text: string) {
  await setSetting('profile', { text: text.slice(0, 20_000) });
  return getProfile();
}

async function profileBlock() {
  const { text } = await getProfile();
  return `PERFIL (escrito pela própria pessoa; é a única fonte sobre a experiência dela):\n${text.trim() || '(ainda não preenchido: trate a experiência como desconhecida e diga isso)'}`;
}

// ── Chamada ao modelo ──────────────────────────────────────────────────────

const MENTOR_BASE = [
  'Você é o mentor de carreira de uma pessoa que está migrando de produto e projetos para engenharia de software com foco em IA, no Brasil.',
  'Você é um engenheiro de IA sênior que já conduziu muitas entrevistas técnicas e com gestores. Fala em português do Brasil, direto, sem elogio vazio, com a pessoa (você).',
  'Use só a experiência que está no PERFIL. Nunca invente experiência, empresa, número ou tecnologia. Quando o perfil não sustenta um requisito, a recomendação é dizer a verdade com firmeza: o que fez de parecido, o que estudou ou construiu no portfólio e como faria.',
  'Corrija erros técnicos com precisão: o que estava errado e qual é a forma certa.',
].join('\n');

const CARD_RULES =
  ` ${AREA_GUIDE}` +
  ' Cada card cobre UM conceito: title curto (o conceito); points com 3 ou 4 fatos verificáveis em frases completas (o que é, por que existe, como funciona, custo ou limite), corretos e sem repetir o title; source é a URL de uma documentação oficial confiável ou vazio. Não crie card para um conceito que já está no CATÁLOGO.';

type Effort = 'low' | 'medium' | 'high';

async function askMentor<T>(system: string, content: string, schema: Record<string, unknown>, effort: Effort, maxTokens: number): Promise<T> {
  if (!claudeClient) throw new StudyError('A chave da Anthropic não está configurada.', 503);
  const response = await claudeClient.beta.messages.parse({
    model: LARGE_MODEL,
    max_tokens: maxTokens,
    output_config: { effort, format: betaJSONSchemaOutputFormat(schema as never) },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason === 'refusal') throw new StudyError('O modelo recusou esta análise.', 502);
  if (response.stop_reason === 'max_tokens') throw new StudyError('A análise ficou longa demais. Tente com um texto menor.', 502);
  const parsed = response.parsed_output as T | null;
  if (!parsed) throw new StudyError('Não consegui ler a análise do mentor. Tente de novo.', 502);
  return parsed;
}

const errorText = (error: unknown) => (error instanceof StudyError ? error.message : 'Algo deu errado na análise. Tente de novo.');

async function insertCards(db: { query: (sql: string, params: unknown[]) => Promise<unknown> }, kind: 'job' | 'interview', sourceId: string, track: string, cards: NewCard[]) {
  for (const c of cards) {
    await db.query(
      `INSERT INTO study.custom_cards (id, track, source_kind, source_id, title, points, source, area) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [c.id, track, kind, sourceId, c.title, JSON.stringify(c.points), c.source, c.area ?? null]
    );
  }
}

async function markStale(table: 'jobs' | 'interviews') {
  await requirePool().query(
    `UPDATE study.${table} SET status = 'error', error = 'A análise foi interrompida. Apague e envie de novo.'
      WHERE status = 'processing' AND created_at < now() - interval '${STALE_MINUTES} minutes'`
  );
}

// ── Vagas ──────────────────────────────────────────────────────────────────

export type RequirementLevel = 'forte' | 'parcial' | 'lacuna';

export interface JobAnalysis {
  summary: string;
  fitScore: number;
  fitVerdict: string;
  requirements: Array<{ requirement: string; level: RequirementLevel; evidence: string; cardIds: string[] }>;
  newCards: NewCard[];
  questions: Array<{ question: string; why: string; outline: string[]; avoid: string }>;
  pitch: string;
  emphasize: string[];
  risks: Array<{ risk: string; howToHandle: string }>;
}

const strList = { type: 'array', items: { type: 'string' } } as const;

const JOB_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    fitScore: { type: 'integer' },
    fitVerdict: { type: 'string' },
    requirements: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          requirement: { type: 'string' },
          level: { type: 'string', enum: ['forte', 'parcial', 'lacuna'] },
          evidence: { type: 'string' },
          cardIds: strList,
        },
        required: ['requirement', 'level', 'evidence', 'cardIds'],
        additionalProperties: false,
      },
    },
    newCards: { type: 'array', items: CARD_ITEM },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: { question: { type: 'string' }, why: { type: 'string' }, outline: strList, avoid: { type: 'string' } },
        required: ['question', 'why', 'outline', 'avoid'],
        additionalProperties: false,
      },
    },
    pitch: { type: 'string' },
    emphasize: strList,
    risks: {
      type: 'array',
      items: {
        type: 'object',
        properties: { risk: { type: 'string' }, howToHandle: { type: 'string' } },
        required: ['risk', 'howToHandle'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'fitScore', 'fitVerdict', 'requirements', 'newCards', 'questions', 'pitch', 'emphasize', 'risks'],
  additionalProperties: false,
};

const JOB_SYSTEM = [
  MENTOR_BASE,
  '',
  'Tarefa: analisar uma VAGA contra o PERFIL para preparar a pessoa para as próximas etapas (entrevista com gestor e entrevista técnica).',
  '- summary: 2 ou 3 frases sobre o que a vaga é de verdade (nível, foco, o que o gestor vai cobrar), lendo nas entrelinhas.',
  '- fitScore: aderência de 0 a 100 hoje. fitVerdict: uma frase honesta com o porquê.',
  '- requirements: os 8 a 14 requisitos que mais importam, cada um com level (forte, parcial ou lacuna) pelo que o PERFIL sustenta, evidence (uma frase: o que do perfil sustenta ou o que falta) e cardIds (ids do CATÁLOGO que treinam esse requisito; pode ser vazio).',
  '- O CATÁLOGO é o que a pessoa já treina comigo. Separe, em cada requisito, o que já está coberto do que é novo: uma tecnologia, prática ou conceito citado na vaga que nenhum card do CATÁLOGO ensina.',
  `- newCards: até 10 cards, um para cada conceito novo, primeiro os de lacuna, depois parcial e por fim forte. Não repita o que já é treinado; se tudo já está coberto, devolva a lista vazia. Só vira card o que se testa com pergunta técnica ou de método (tempo de experiência e traço pessoal não viram card). covers: a posição, a partir de 0, do item de requirements que pediu o card.${CARD_RULES}`,
  '- questions: 8 a 10 perguntas prováveis nas entrevistas desta vaga (técnicas, de experiência e comportamentais). why: o que o entrevistador quer avaliar. outline: 3 a 5 tópicos curtos de uma resposta forte com a experiência real do PERFIL (situação, ação e resultado quando for experiência). avoid: o erro mais comum nessa resposta.',
  '- pitch: a apresentação de 60 a 90 segundos para esta vaga, em primeira pessoa e pronta para falar: quem sou, o que fiz de mais relevante para esta vaga com um resultado concreto, e por que esta vaga.',
  '- emphasize: 3 a 5 pontos do perfil para puxar na conversa.',
  '- risks: 3 a 5 pontos em que a pessoa vai ser questionada (lacunas, transição de carreira), cada um com howToHandle: como responder com honestidade e confiança.',
].join('\n');

export interface JobRow {
  id: string;
  createdAt: string;
  company: string;
  role: string;
  description: string;
  status: 'processing' | 'ready' | 'error';
  error: string | null;
  analysis: JobAnalysis | null;
  /** Um item por requisito, na mesma ordem. */
  coverage: Coverage[];
  cardCount: number;
}

export async function listJobs(): Promise<JobRow[]> {
  await markStale('jobs');
  const { rows } = await requirePool().query<{
    id: string;
    created_at: Date;
    company: string;
    role: string;
    description: string;
    status: JobRow['status'];
    error: string | null;
    analysis: JobAnalysis | null;
    card_count: string;
  }>(
    `SELECT j.*, (SELECT count(*) FROM study.custom_cards c WHERE c.source_id = j.id) AS card_count
       FROM study.jobs j ORDER BY j.created_at DESC`
  );
  const cover = await loadCoverage();
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at.toISOString(),
    company: r.company,
    role: r.role,
    description: r.description,
    status: r.status,
    error: r.error,
    analysis: r.analysis,
    coverage: r.analysis ? cover(r.analysis.requirements, r.analysis.newCards) : [],
    cardCount: Number(r.card_count),
  }));
}

export async function createJob(input: { company: string; role: string; description: string }): Promise<{ id: string }> {
  const { rows } = await requirePool().query<{ id: string }>(
    'INSERT INTO study.jobs (company, role, description) VALUES ($1, $2, $3) RETURNING id',
    [input.company, input.role, input.description]
  );
  const id = rows[0].id;
  void analyzeJob(id, input);
  return { id };
}

async function analyzeJob(id: string, input: { company: string; role: string; description: string }) {
  const db = requirePool();
  try {
    const [profile, catalog] = await Promise.all([profileBlock(), catalogText()]);
    const parsed = await askMentor<JobAnalysis>(
      JOB_SYSTEM,
      [
        profile,
        `CATÁLOGO DE CARDS (id · trilha · conceito):\n${catalog.text}`,
        `VAGA: ${input.company}${input.role ? ` · ${input.role}` : ''}\n${input.description}`,
      ].join('\n\n'),
      JOB_SCHEMA,
      'medium',
      16_000
    );
    const cards = cleanCards(parsed.newCards, 10, 'job', parsed.requirements.length, catalog.cards);
    const analysis: JobAnalysis = {
      ...parsed,
      fitScore: Math.max(0, Math.min(100, Math.round(parsed.fitScore))),
      requirements: parsed.requirements.map((r) => ({ ...r, cardIds: r.cardIds.filter((c) => catalog.ids.has(c)) })),
      newCards: cards,
    };
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await insertCards(client, 'job', id, jobTrack(id), cards);
      await client.query(`UPDATE study.jobs SET status = 'ready', error = NULL, analysis = $2 WHERE id = $1`, [id, JSON.stringify(analysis)]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Análise da vaga:', (error as Error).message);
    await db.query(`UPDATE study.jobs SET status = 'error', error = $2 WHERE id = $1`, [id, errorText(error)]).catch(() => {});
  }
}

/** Apaga a vaga e os cards dela (com o progresso deles). As revisões já feitas ficam no histórico. */
export async function deleteJob(id: string) {
  await deleteWithCards('jobs', id);
}

async function deleteWithCards(table: 'jobs' | 'interviews', id: string) {
  const client = await requirePool().connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM study.card_state WHERE card_id IN (SELECT id FROM study.custom_cards WHERE source_id = $1)', [id]);
    await client.query('DELETE FROM study.custom_cards WHERE source_id = $1', [id]);
    const { rowCount } = await client.query(`DELETE FROM study.${table} WHERE id = $1`, [id]);
    await client.query('COMMIT');
    if (!rowCount) throw new StudyError('Não encontrei este item.', 404);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// ── Entrevistas ────────────────────────────────────────────────────────────

export const DIMENSIONS = [
  'Estrutura e concisão',
  'Profundidade técnica',
  'Precisão técnica',
  'Evidências e métricas',
  'Postura e confiança',
  'Aderência à vaga',
] as const;

export const MOMENT_KINDS = ['erro técnico', 'estrutura', 'postura', 'inconsistência', 'oportunidade perdida'] as const;

export const TOPIC_PERFORMANCE = ['bem', 'parcial', 'mal'] as const;

export interface InterviewAnalysis {
  summary: string;
  scores: Array<{ dimension: (typeof DIMENSIONS)[number]; score: number; comment: string }>;
  strengths: string[];
  moments: Array<{ quote: string; kind: (typeof MOMENT_KINDS)[number]; problem: string; better: string }>;
  habits: string[];
  /** Ausente nas análises feitas antes de existir. */
  topics?: Array<{ topic: string; performance: (typeof TOPIC_PERFORMANCE)[number]; cardIds: string[] }>;
  newCards: NewCard[];
  nextSteps: string[];
}

const INTERVIEW_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    scores: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dimension: { type: 'string', enum: [...DIMENSIONS] },
          score: { type: 'integer' },
          comment: { type: 'string' },
        },
        required: ['dimension', 'score', 'comment'],
        additionalProperties: false,
      },
    },
    strengths: strList,
    moments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          quote: { type: 'string' },
          kind: { type: 'string', enum: [...MOMENT_KINDS] },
          problem: { type: 'string' },
          better: { type: 'string' },
        },
        required: ['quote', 'kind', 'problem', 'better'],
        additionalProperties: false,
      },
    },
    habits: strList,
    topics: {
      type: 'array',
      items: {
        type: 'object',
        properties: { topic: { type: 'string' }, performance: { type: 'string', enum: [...TOPIC_PERFORMANCE] }, cardIds: strList },
        required: ['topic', 'performance', 'cardIds'],
        additionalProperties: false,
      },
    },
    newCards: { type: 'array', items: CARD_ITEM },
    nextSteps: strList,
  },
  required: ['summary', 'scores', 'strengths', 'moments', 'habits', 'topics', 'newCards', 'nextSteps'],
  additionalProperties: false,
};

const INTERVIEW_SYSTEM = [
  MENTOR_BASE,
  '',
  'Tarefa: fazer o raio-x de uma ENTREVISTA real da pessoa do PERFIL. A transcrição é automática e tem erros de transcrição e de atribuição de falas: ignore-os e não os conte como erro da pessoa.',
  '- summary: 2 ou 3 frases: como a entrevista foi e o que mais pesou a favor e contra.',
  `- scores: uma nota de 1 a 5 para cada dimensão (${DIMENSIONS.join('; ')}), com comment de uma frase.`,
  '- strengths: 3 a 5 coisas que funcionaram e devem ser mantidas.',
  '- moments: 6 a 12 momentos que custaram pontos, na ordem em que aconteceram. quote: trecho curto e literal da fala da pessoa (até 30 palavras). kind: o tipo. problem: por que isso pesa contra, do ponto de vista de quem entrevista. better: como dizer, em primeira pessoa e pronto para falar (até 90 palavras), sem inventar experiência; num erro técnico, a explicação certa.',
  '- Compare números e fatos ditos com o PERFIL e com as OUTRAS ENTREVISTAS: valores diferentes para a mesma coisa são inconsistência, e o entrevistador pode perceber.',
  '- habits: os vícios de fala e de postura que se repetem (ex.: pedir desculpas, se diminuir, rodeios, não responder a pergunta feita), cada um com a troca recomendada.',
  '- topics: os temas técnicos e de método que o entrevistador perguntou ou citou como importantes para a vaga (até 12), com performance (bem, parcial ou mal) e cardIds: os ids do CATÁLOGO que treinam o tema (pode ser vazio). O CATÁLOGO é o que a pessoa já treina comigo.',
  `- newCards: até 8 cards, um para cada conceito que nenhum card do CATÁLOGO ensina: primeiro os que a pessoa errou ou não soube explicar, depois os que apareceram na conversa, mesmo que ela tenha ido bem. Se tudo já está coberto, devolva a lista vazia. covers: a posição, a partir de 0, do item de topics que pediu o card.${CARD_RULES}`,
  '- nextSteps: 3 a 5 ações concretas antes da próxima entrevista.',
].join('\n');

export interface InterviewRow {
  id: string;
  createdAt: string;
  company: string;
  jobId: string | null;
  status: 'processing' | 'ready' | 'error';
  error: string | null;
  analysis: InterviewAnalysis | null;
  /** Um item por tema, na mesma ordem. */
  coverage: Coverage[];
  cardCount: number;
  words: number;
}

export async function listInterviews(): Promise<InterviewRow[]> {
  await markStale('interviews');
  const { rows } = await requirePool().query<{
    id: string;
    created_at: Date;
    company: string;
    job_id: string | null;
    status: InterviewRow['status'];
    error: string | null;
    analysis: InterviewAnalysis | null;
    card_count: string;
    words: number;
  }>(
    `SELECT i.id, i.created_at, i.company, i.job_id, i.status, i.error, i.analysis,
            (SELECT count(*) FROM study.custom_cards c WHERE c.source_id = i.id) AS card_count,
            coalesce(array_length(regexp_split_to_array(trim(i.transcript), '\\s+'), 1), 0) AS words
       FROM study.interviews i ORDER BY i.created_at DESC`
  );
  const cover = await loadCoverage();
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at.toISOString(),
    company: r.company,
    jobId: r.job_id,
    status: r.status,
    error: r.error,
    analysis: r.analysis,
    coverage: r.analysis ? cover(r.analysis.topics ?? [], r.analysis.newCards) : [],
    cardCount: Number(r.card_count),
    words: r.words,
  }));
}

export async function createInterview(input: { company: string; jobId: string | null; transcript: string }): Promise<{ id: string }> {
  const { rows } = await requirePool().query<{ id: string }>(
    'INSERT INTO study.interviews (company, job_id, transcript) VALUES ($1, $2, $3) RETURNING id',
    [input.company, input.jobId, input.transcript]
  );
  const id = rows[0].id;
  void analyzeInterview(id, input);
  return { id };
}

async function analyzeInterview(id: string, input: { company: string; jobId: string | null; transcript: string }) {
  const db = requirePool();
  try {
    const [profile, catalog, job, others] = await Promise.all([
      profileBlock(),
      catalogText(),
      input.jobId
        ? db.query<{ company: string; role: string; description: string }>('SELECT company, role, description FROM study.jobs WHERE id = $1', [input.jobId])
        : null,
      db.query<{ company: string; summary: string | null }>(
        `SELECT company, analysis->>'summary' AS summary FROM study.interviews WHERE id <> $1 AND status = 'ready' ORDER BY created_at DESC LIMIT 6`,
        [id]
      ),
    ]);
    const jobRow = job?.rows[0];
    const parsed = await askMentor<InterviewAnalysis>(
      INTERVIEW_SYSTEM,
      [
        profile,
        `CATÁLOGO DE CARDS (id · trilha · conceito):\n${catalog.text}`,
        others.rows.length
          ? `OUTRAS ENTREVISTAS (resumo do mentor):\n${others.rows.map((o) => `- ${o.company}: ${o.summary ?? ''}`).join('\n')}`
          : 'OUTRAS ENTREVISTAS: nenhuma analisada ainda.',
        jobRow ? `VAGA: ${jobRow.company}${jobRow.role ? ` · ${jobRow.role}` : ''}\n${jobRow.description}` : 'VAGA: não informada; deduza pelo que o entrevistador conta.',
        `ENTREVISTA: ${input.company}\n${input.transcript}`,
      ].join('\n\n'),
      INTERVIEW_SCHEMA,
      'medium',
      16_000
    );
    const topics = (parsed.topics ?? []).map((t) => ({ ...t, cardIds: t.cardIds.filter((c) => catalog.ids.has(c)) }));
    const cards = cleanCards(parsed.newCards, 8, 'interview', topics.length, catalog.cards);
    const order = new Map(DIMENSIONS.map((d, i) => [d, i]));
    const analysis: InterviewAnalysis = {
      ...parsed,
      scores: parsed.scores
        .map((s) => ({ ...s, score: Math.max(1, Math.min(5, Math.round(s.score))) }))
        .sort((a, b) => (order.get(a.dimension) ?? 9) - (order.get(b.dimension) ?? 9)),
      topics,
      newCards: cards,
    };
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await insertCards(client, 'interview', id, INTERVIEW_TRACK, cards);
      await client.query(`UPDATE study.interviews SET status = 'ready', error = NULL, analysis = $2 WHERE id = $1`, [id, JSON.stringify(analysis)]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Análise da entrevista:', (error as Error).message);
    await db.query(`UPDATE study.interviews SET status = 'error', error = $2 WHERE id = $1`, [id, errorText(error)]).catch(() => {});
  }
}

export async function deleteInterview(id: string) {
  await deleteWithCards('interviews', id);
}

// ── Treino de resposta ─────────────────────────────────────────────────────

interface DrillFeedback {
  score: number;
  verdict: string;
  strengths: string[];
  gaps: string[];
  better: string;
}

interface DrillOutput extends DrillFeedback {
  area: Area;
  shownLevel: Level;
  levelReason: string;
  nextStep: string;
}

export interface DrillResult extends DrillFeedback {
  areaLabel: string;
  shown: { level: Level; label: string; reason: string; nextStep: string };
  /** Se esta tentativa entrou na conta do nível. */
  counted: boolean;
}

const DRILL_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'integer' },
    verdict: { type: 'string' },
    strengths: strList,
    gaps: strList,
    better: { type: 'string' },
    area: { type: 'string', enum: [...AREAS] },
    shownLevel: { type: 'string', enum: [...LEVELS] },
    levelReason: { type: 'string' },
    nextStep: { type: 'string' },
  },
  required: ['score', 'verdict', 'strengths', 'gaps', 'better', 'area', 'shownLevel', 'levelReason', 'nextStep'],
  additionalProperties: false,
};

const DRILL_SYSTEM = [
  MENTOR_BASE,
  '',
  'Tarefa: avaliar a resposta que a pessoa escreveu para uma PERGUNTA de entrevista, como se ela tivesse falado.',
  '- score de 1 a 5 (5 = resposta que passa com folga numa entrevista sênior). verdict: uma frase com o veredito.',
  '- strengths: até 3 pontos bons. gaps: até 4 pontos que faltaram ou estão errados (erros técnicos já corrigidos).',
  '- better: a resposta forte, em primeira pessoa e pronta para falar, de 80 a 160 palavras, só com a experiência do PERFIL; situação, ação e resultado quando a pergunta for sobre experiência.',
  `- ${AREA_GUIDE} Pergunta sobre experiência, trajetória ou comportamento é sempre entrevista.`,
  LEVEL_RUBRIC,
  'Em pergunta de experiência ou comportamento, o nível vem do que a resposta demonstra: junior conta a tarefa que recebeu; pleno diz o que decidiu e fez, com resultado; senior mostra o problema, a alternativa descartada, o resultado medido e o que aprendeu; especialista acrescenta o efeito além do próprio time.',
].join('\n');

/**
 * Corrige uma resposta. Com `count`, a primeira tentativa na pergunta vira
 * evidência de nível; as seguintes não, porque já viram a resposta forte.
 */
export async function drillAnswer(input: {
  question: string;
  answer: string;
  jobId: string | null;
  count: boolean;
  /** Pergunta sobre este projeto: os fatos com que a resposta é conferida. */
  defense?: DefenseQuestion;
  /** Fatos das outras perguntas sobre o projeto. */
  otherFacts?: string[];
  /** Quanto tempo a pessoa falou, quando usou o ditado. */
  spokenSeconds?: number | null;
}): Promise<DrillResult> {
  const db = requirePool();
  const job = input.jobId
    ? (await db.query<{ company: string; role: string; summary: string | null }>(
        `SELECT company, role, analysis->>'summary' AS summary FROM study.jobs WHERE id = $1`,
        [input.jobId]
      )).rows[0]
    : undefined;
  const parsed = await askMentor<DrillOutput>(
    DRILL_SYSTEM,
    [
      await profileBlock(),
      ...(input.defense
        ? [
            `FATOS DO PROJETO (o que o sistema faz de verdade, conferido no código):\n- ${input.defense.facts.join('\n- ')}`,
            `OUTROS FATOS DO PROJETO (só para não estranhar um fato ou número verdadeiro; não cobre a falta deles):\n- ${(input.otherFacts ?? []).join('\n- ')}`,
            `A pergunta é sobre o projeto de portfólio da pessoa. Confira a resposta com os FATOS: contradizer um fato, trocar um número ou prometer o que o projeto não faz é erro e entra em gaps. Ela não precisa citar todos os fatos. Em better, use só o PERFIL e os FATOS, responda a pergunta já na primeira frase e caiba em ${input.defense.seconds} segundos de fala (cerca de ${Math.round(input.defense.seconds * 2.3)} palavras).`,
          ]
        : []),
      ...(input.spokenSeconds
        ? [`A resposta foi falada em ${input.spokenSeconds} segundos e transcrita pelo navegador: ignore pontuação e palavras trocadas pela transcrição. Se passou do tempo, se desculpou ou deu voltas antes de responder, diga em gaps.`]
        : []),
      job ? `VAGA: ${job.company}${job.role ? ` · ${job.role}` : ''}. ${job.summary ?? ''}` : 'VAGA: geral de engenharia de IA.',
      `PERGUNTA: ${input.question}`,
      `RESPOSTA DA PESSOA:\n${input.answer.trim() || '(em branco)'}`,
    ].join('\n\n'),
    DRILL_SCHEMA,
    'low',
    5_000
  );
  const { area, shownLevel, levelReason, nextStep, ...feedback } = parsed;
  let counted = false;
  if (input.count) {
    const earlier = await db.query(`SELECT 1 FROM study.evidence WHERE kind = 'drill' AND question = $1 LIMIT 1`, [input.question]);
    if (!earlier.rowCount) {
      await insertEvidence(db, {
        kind: 'drill',
        area,
        cardId: null,
        question: input.question,
        answer: input.answer,
        questionLevel: null,
        shownLevel,
        choicesCorrect: 0,
        choicesTotal: 0,
        choiceMs: null,
        thinkMs: null,
        reason: levelReason,
        nextStep,
      });
      counted = true;
    }
  }
  return {
    ...feedback,
    score: Math.max(1, Math.min(5, Math.round(parsed.score))),
    areaLabel: AREA_LABEL[area],
    shown: { level: shownLevel, label: LEVEL_LABEL[shownLevel], reason: levelReason, nextStep },
    counted,
  };
}

// ── Plano da semana ────────────────────────────────────────────────────────

export interface MentorPlan {
  headline: string;
  priorities: Array<{ title: string; why: string; action: string; track: string }>;
  habits: string[];
  week: Array<{ day: string; task: string }>;
}

const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    priorities: {
      type: 'array',
      items: {
        type: 'object',
        properties: { title: { type: 'string' }, why: { type: 'string' }, action: { type: 'string' }, track: { type: 'string' } },
        required: ['title', 'why', 'action', 'track'],
        additionalProperties: false,
      },
    },
    habits: strList,
    week: {
      type: 'array',
      items: {
        type: 'object',
        properties: { day: { type: 'string' }, task: { type: 'string' } },
        required: ['day', 'task'],
        additionalProperties: false,
      },
    },
  },
  required: ['headline', 'priorities', 'habits', 'week'],
  additionalProperties: false,
};

const PLAN_SYSTEM = [
  MENTOR_BASE,
  '',
  'Tarefa: montar o plano de estudo da semana a partir do PERFIL, do NÍVEL por área, do DESEMPENHO nas trilhas, das VAGAS em andamento (lacunas) e do que apareceu nas ENTREVISTAS.',
  '- headline: uma frase com o foco da semana.',
  '- priorities: 3 a 5 prioridades em ordem. why cita o dado que motivou (nível baixo numa área, lacuna de uma vaga, acerto baixo numa trilha, erro numa entrevista). action: o que fazer, concreto. track: o id de uma das TRILHAS listadas que treina isso, ou vazio.',
  '- habits: até 3 hábitos de fala para treinar em voz alta, com o jeito certo.',
  '- week: 5 itens, um por dia útil (Segunda a Sexta), cada um cabendo em 30 a 45 minutos e misturando estudo dos cards, treino de resposta em voz alta e prática técnica (construir algo pequeno).',
].join('\n');

export interface PlanInput {
  tracks: Array<{ page: string; topic: string; total: number; started: number; due: number; accuracy: number | null; recall: number | null }>;
}

export async function getPlan(): Promise<{ plan: MentorPlan; generatedAt: string } | null> {
  const saved = await getSetting<MentorPlan>('plan');
  return saved ? { plan: saved.value, generatedAt: saved.updatedAt } : null;
}

export async function buildPlan(input: PlanInput): Promise<{ plan: MentorPlan; generatedAt: string }> {
  const [profile, jobs, interviews, levels] = await Promise.all([profileBlock(), listJobs(), listInterviews(), levelReport()]);
  const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`);
  const trackIds = new Set(input.tracks.map((t) => t.page));
  const plan = await askMentor<MentorPlan>(
    PLAN_SYSTEM,
    [
      profile,
      `NÍVEL (medido pelas respostas; de iniciante a especialista):\n${levelText(levels)}`,
      `TRILHAS (id · tema · iniciados/total · acertos · lembrança · vencendo):\n${input.tracks
        .map((t) => `${t.page} · ${t.topic} · ${t.started}/${t.total} · ${pct(t.accuracy)} · ${pct(t.recall)} · ${t.due}`)
        .join('\n')}`,
      `VAGAS:\n${
        jobs
          .filter((j) => j.analysis)
          .map(
            (j) =>
              `- ${j.company} · ${j.role} (aderência ${j.analysis!.fitScore}): lacunas: ${j.analysis!.requirements
                .filter((r) => r.level !== 'forte')
                .map((r) => `${r.requirement} (${r.level})`)
                .join('; ')}`
          )
          .join('\n') || 'nenhuma'
      }`,
      `ENTREVISTAS:\n${
        interviews
          .filter((i) => i.analysis)
          .map(
            (i) =>
              `- ${i.company}: ${i.analysis!.summary} Notas: ${i.analysis!.scores.map((s) => `${s.dimension} ${s.score}`).join(', ')}. Vícios: ${i.analysis!.habits.join('; ')}`
          )
          .join('\n') || 'nenhuma'
      }`,
    ].join('\n\n'),
    PLAN_SCHEMA,
    'low',
    6_000
  );
  const clean: MentorPlan = {
    ...plan,
    priorities: plan.priorities.map((p) => ({ ...p, track: trackIds.has(p.track) ? p.track : '' })),
  };
  await setSetting('plan', clean);
  return (await getPlan())!;
}
