/**
 * Quem entra no laboratório: só a conta de LAB_ALLOWED_ACCOUNT, lida do token
 * assinado no login. Vale para todas as rotas /api/lab.
 *
 * - desligado (o padrão, e sempre em produção): 404;
 * - sem login ou login vencido: 401;
 * - login de outra conta, ou sem conta identificada: 403.
 */
import type { RequestHandler } from 'express';
import { config } from '../config';
import { bearerToken, sessionOf } from '../study/auth';

export const requireLab: RequestHandler = (req, res, next) => {
  if (!config.labEnabled) return res.status(404).json({ error: 'O laboratório está desligado neste ambiente.' });
  const session = sessionOf(bearerToken(req));
  if (!session) return res.status(401).json({ error: 'Entre em Estudos para usar o laboratório.' });
  if (!config.labAllowedAccount || session.account !== config.labAllowedAccount) {
    return res.status(403).json({ error: 'Esta conta não tem acesso ao laboratório. Se for a sua, saia e entre de novo em Estudos.' });
  }
  next();
};
