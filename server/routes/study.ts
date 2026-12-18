/**
 * Rotas da área de estudo (privada):
 *
 * POST /api/study/login     senha → token de 12 horas
 * GET  /api/study/check     o token ainda vale?
 * POST /api/study/session   { page, early? } → até 2 cards com as perguntas geradas
 * POST /api/study/grade     { sessionId, cardId, choices, open } → correção e nota sugerida
 * POST /api/study/rate      { sessionId, cardId, rating } → próxima data (FSRS) e XP
 * GET  /api/study/stats     pontuação, sequência e desempenho por tema
 */
import { Router, type Response } from 'express';
import { rateLimit } from '../http/rateLimit';
import { issueToken, passwordMatches, requireStudy, studyConfigured } from '../study/auth';
import { PAGE_TOPICS, type StudyPage } from '../study/cards';
import { StudyError, gradeCard, rateCard, startSession, studyStats, type RatingName } from '../study/engine';

export const studyRouter = Router();

const loginLimit = rateLimit({ windowMs: 15 * 60_000, max: 10 });
const sessionLimit = rateLimit({ windowMs: 60 * 60_000, max: 120 });

const PAGES = Object.keys(PAGE_TOPICS) as StudyPage[];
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
  const page = req.body?.page === 'all' ? 'all' : PAGES.includes(req.body?.page) ? (req.body.page as StudyPage) : null;
  if (!page) return res.status(400).json({ error: 'Página inválida.' });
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
    res.json(await gradeCard(sessionId, cardId, choices.map(Number), typeof open === 'string' ? open : ''));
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
