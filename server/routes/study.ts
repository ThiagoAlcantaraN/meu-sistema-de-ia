/**
 * Rotas da área de estudo (privada):
 *
 * POST /api/study/login     senha → token de 12 horas
 * GET  /api/study/check     o token ainda vale?
 * POST /api/study/session   { page, early? } → até 2 cards com as perguntas geradas
 * POST /api/study/grade     { sessionId, cardId, choices, open, choiceMs?, thinkMs? } → correção e nota sugerida
 * POST /api/study/rate      { sessionId, cardId, rating } → próxima data (FSRS) e XP
 * GET  /api/study/stats     pontuação, sequência e desempenho por tema
 * GET  /api/study/level     meu nível de senioridade, geral e por área (server/study/levels.ts)
 *
 * Teste de nivelamento (server/study/placement.ts):
 * GET  /api/study/placement/current  o teste que ficou pela metade, para continuar (ou null)
 * POST /api/study/placement          começa e devolve a primeira pergunta (o aberto fica para trás)
 * POST /api/study/placement/answer   { id, index, choice | open, ms?, thinkMs? } → a próxima pergunta; choice nulo = não sei
 * POST /api/study/placement/finish   { id } → correção e nível; pode vir antes do fim
 *
 * Mentor (server/study/mentor.ts):
 * GET/POST   /api/study/jobs            vagas; o POST devolve o id e analisa em segundo plano
 * DELETE     /api/study/jobs/:id        apaga a vaga e os cards dela
 * GET/POST   /api/study/interviews      entrevistas (transcrição → raio-x), também em segundo plano
 * DELETE     /api/study/interviews/:id
 * POST       /api/study/drill           { question, answer, jobId?, count?, defenseId?, spokenSeconds? } → correção como entrevistador
 * GET        /api/study/defense         perguntas difíceis sobre este projeto, com os fatos
 * GET/PUT    /api/study/profile         meu perfil, a fonte do mentor sobre a minha experiência
 * GET/POST   /api/study/plan            plano da semana (o POST gera um novo)
 */
import { Router, type Response } from 'express';
import { rateLimit } from '../http/rateLimit';
import { issueToken, passwordMatches, requireStudy, studyConfigured } from '../study/auth';
import { StudyError, gradeCard, rateCard, startSession, studyStats, type RatingName } from '../study/engine';
import {
  buildPlan,
  createInterview,
  createJob,
  deleteInterview,
  deleteJob,
  drillAnswer,
  getPlan,
  getProfile,
  listInterviews,
  listJobs,
  saveProfile,
} from '../study/mentor';
import { listDefense } from '../study/defense';
import { cleanMs, levelReport } from '../study/levels';
import { answerPlacement, currentPlacement, finishPlacement, startPlacement } from '../study/placement';

export const studyRouter = Router();

const loginLimit = rateLimit({ windowMs: 15 * 60_000, max: 10 });
const sessionLimit = rateLimit({ windowMs: 60 * 60_000, max: 120 });
const mentorLimit = rateLimit({ windowMs: 60 * 60_000, max: 40 });

const TRACK = /^(all|[a-z-]{2,40}|vaga:[0-9a-f-]{36})$/;
const UUID = /^[0-9a-f-]{36}$/;
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const RATINGS: RatingName[] = ['again', 'hard', 'good', 'easy'];

function fail(res: Response, error: unknown, where: string) {
  if (error instanceof StudyError) return res.status(error.status).json({ error: error.message });
  console.error(`${where}:`, (error as Error).message);
  res.status(500).json({ error: 'Algo deu errado no servidor.' });
}

studyRouter.post('/study/login', loginLimit, (req, res) => {
  if (!studyConfigured()) return res.status(503).json({ error: 'A área de estudo não está configurada.' });
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!passwordMatches(password)) return res.status(401).json({ error: 'Senha incorreta.' });
  res.json(issueToken());
});

studyRouter.get('/study/check', requireStudy, (_req, res) => res.json({ ok: true }));

studyRouter.post('/study/session', requireStudy, sessionLimit, async (req, res) => {
  const page = typeof req.body?.page === 'string' && TRACK.test(req.body.page) ? (req.body.page as string) : null;
  if (!page) return res.status(400).json({ error: 'Trilha inválida.' });
  try {
    res.json(await startSession(page, req.body?.early === true));
  } catch (error) {
    fail(res, error, 'POST /api/study/session');
  }
});

studyRouter.post('/study/grade', requireStudy, sessionLimit, async (req, res) => {
  const { sessionId, cardId, choices, open } = req.body ?? {};
  if (typeof sessionId !== 'string' || typeof cardId !== 'string' || !Array.isArray(choices)) {
    return res.status(400).json({ error: 'Faltam as respostas.' });
  }
  try {
    const timing = { choiceMs: cleanMs(req.body.choiceMs), thinkMs: cleanMs(req.body.thinkMs) };
    res.json(await gradeCard(sessionId, cardId, choices.map(Number), typeof open === 'string' ? open : '', timing));
  } catch (error) {
    fail(res, error, 'POST /api/study/grade');
  }
});

studyRouter.post('/study/rate', requireStudy, async (req, res) => {
  const { sessionId, cardId, rating } = req.body ?? {};
  if (typeof sessionId !== 'string' || typeof cardId !== 'string' || !RATINGS.includes(rating)) {
    return res.status(400).json({ error: 'Nota inválida.' });
  }
  try {
    res.json(await rateCard(sessionId, cardId, rating));
  } catch (error) {
    fail(res, error, 'POST /api/study/rate');
  }
});

studyRouter.get('/study/stats', requireStudy, async (_req, res) => {
  try {
    res.json(await studyStats());
  } catch (error) {
    fail(res, error, 'GET /api/study/stats');
  }
});

studyRouter.get('/study/level', requireStudy, async (_req, res) => {
  try {
    res.json(await levelReport());
  } catch (error) {
    fail(res, error, 'GET /api/study/level');
  }
});

// ── Teste de nivelamento ────────────────────────────────────────────────────

const PLACEMENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

studyRouter.get('/study/placement/current', requireStudy, async (_req, res) => {
  try {
    res.json(await currentPlacement());
  } catch (error) {
    fail(res, error, 'GET /api/study/placement/current');
  }
});

studyRouter.post('/study/placement', requireStudy, mentorLimit, async (_req, res) => {
  try {
    res.json(await startPlacement());
  } catch (error) {
    fail(res, error, 'POST /api/study/placement');
  }
});

studyRouter.post('/study/placement/answer', requireStudy, sessionLimit, async (req, res) => {
  const { id, index, choice, open, ms, thinkMs } = req.body ?? {};
  if (typeof id !== 'string' || !PLACEMENT_ID.test(id) || !Number.isInteger(index)) return res.status(400).json({ error: 'Teste inválido.' });
  try {
    const answer = { choice: Number.isInteger(choice) ? choice : null, open: text(open, 4_000), ms: cleanMs(ms), thinkMs: cleanMs(thinkMs) };
    res.json(await answerPlacement(id, index, answer));
  } catch (error) {
    fail(res, error, 'POST /api/study/placement/answer');
  }
});

studyRouter.post('/study/placement/finish', requireStudy, sessionLimit, async (req, res) => {
  if (typeof req.body?.id !== 'string' || !PLACEMENT_ID.test(req.body.id)) return res.status(400).json({ error: 'Teste inválido.' });
  try {
    res.json(await finishPlacement(req.body.id));
  } catch (error) {
    fail(res, error, 'POST /api/study/placement/finish');
  }
});

// ── Mentor ──────────────────────────────────────────────────────────────────

studyRouter.get('/study/jobs', requireStudy, async (_req, res) => {
  try {
    res.json(await listJobs());
  } catch (error) {
    fail(res, error, 'GET /api/study/jobs');
  }
});

studyRouter.post('/study/jobs', requireStudy, mentorLimit, async (req, res) => {
  const company = text(req.body?.company, 120);
  const role = text(req.body?.role, 160);
  const description = text(req.body?.description, 30_000);
  if (!company || description.length < 80) return res.status(400).json({ error: 'Informe a empresa e cole a descrição da vaga.' });
  try {
    res.status(202).json(await createJob({ company, role, description }));
  } catch (error) {
    fail(res, error, 'POST /api/study/jobs');
  }
});

studyRouter.delete('/study/jobs/:id', requireStudy, async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Id inválido.' });
  try {
    await deleteJob(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    fail(res, error, 'DELETE /api/study/jobs');
  }
});

studyRouter.get('/study/interviews', requireStudy, async (_req, res) => {
  try {
    res.json(await listInterviews());
  } catch (error) {
    fail(res, error, 'GET /api/study/interviews');
  }
});

studyRouter.post('/study/interviews', requireStudy, mentorLimit, async (req, res) => {
  const company = text(req.body?.company, 120);
  const transcript = text(req.body?.transcript, 120_000);
  const jobId = typeof req.body?.jobId === 'string' && UUID.test(req.body.jobId) ? req.body.jobId : null;
  if (!company || transcript.length < 300) return res.status(400).json({ error: 'Informe a empresa e cole a transcrição da entrevista.' });
  try {
    res.status(202).json(await createInterview({ company, jobId, transcript }));
  } catch (error) {
    fail(res, error, 'POST /api/study/interviews');
  }
});

studyRouter.delete('/study/interviews/:id', requireStudy, async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Id inválido.' });
  try {
    await deleteInterview(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    fail(res, error, 'DELETE /api/study/interviews');
  }
});

studyRouter.post('/study/drill', requireStudy, mentorLimit, async (req, res) => {
  const question = text(req.body?.question, 1_000);
  const answer = text(req.body?.answer, 6_000);
  const jobId = typeof req.body?.jobId === 'string' && UUID.test(req.body.jobId) ? req.body.jobId : null;
  if (!question || !answer) return res.status(400).json({ error: 'Escreva a sua resposta antes de enviar.' });
  try {
    const project = typeof req.body?.defenseId === 'string' ? await listDefense() : [];
    const defense = project.find((q) => q.id === req.body.defenseId);
    const spoken = Number(req.body?.spokenSeconds);
    res.json(
      await drillAnswer({
        question: defense?.question ?? question,
        answer,
        jobId,
        count: req.body?.count === true,
        defense,
        otherFacts: project.filter((q) => q !== defense).flatMap((q) => q.facts),
        spokenSeconds: spoken > 0 && spoken < 1800 ? Math.round(spoken) : null,
      })
    );
  } catch (error) {
    fail(res, error, 'POST /api/study/drill');
  }
});

studyRouter.get('/study/defense', requireStudy, async (_req, res) => {
  try {
    res.json(await listDefense());
  } catch (error) {
    fail(res, error, 'GET /api/study/defense');
  }
});

studyRouter.get('/study/profile', requireStudy, async (_req, res) => {
  try {
    res.json(await getProfile());
  } catch (error) {
    fail(res, error, 'GET /api/study/profile');
  }
});

studyRouter.put('/study/profile', requireStudy, async (req, res) => {
  try {
    res.json(await saveProfile(text(req.body?.text, 20_000)));
  } catch (error) {
    fail(res, error, 'PUT /api/study/profile');
  }
});

studyRouter.get('/study/plan', requireStudy, async (_req, res) => {
  try {
    res.json(await getPlan());
  } catch (error) {
    fail(res, error, 'GET /api/study/plan');
  }
});

studyRouter.post('/study/plan', requireStudy, mentorLimit, async (_req, res) => {
  try {
    const stats = await studyStats();
    res.json(await buildPlan({ tracks: stats.pages }));
  } catch (error) {
    fail(res, error, 'POST /api/study/plan');
  }
});
