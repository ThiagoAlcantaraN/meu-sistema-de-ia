/**
 * GET /api/study/observability?days=7|30&mine=1  métricas do front-end (Application Insights);
 *     sem mine=1, os navegadores do dono ficam fora da conta
 *
 * Fica sob /api/study porque usa o mesmo login da área privada.
 */
import { Router } from 'express';
import { rateLimit } from '../http/rateLimit';
import { AppInsightsError, PERIODS, loadMetrics, missingSetup } from '../observability/appInsights';
import { requireStudy } from '../study/auth';

export const observabilityRouter = Router();

const limit = rateLimit({ windowMs: 60 * 60_000, max: 120 });

observabilityRouter.get('/study/observability', requireStudy, limit, async (req, res) => {
  const days = PERIODS.find((p) => p === Number(req.query.days)) ?? PERIODS[0];
  const missing = missingSetup();
  if (missing) return res.json({ missing, metrics: null });
  try {
    res.json({ missing: null, metrics: await loadMetrics(days, req.query.mine === '1') });
  } catch (error) {
    console.error('GET /api/study/observability:', (error as Error).message);
    res.status(502).json({
      error: error instanceof AppInsightsError ? error.message : 'Não foi possível consultar o Application Insights.',
    });
  }
});
