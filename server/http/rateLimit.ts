/**
 * Limite simples de requisições por IP, em memória. Suficiente para uma
 * instância só (o App Service deste projeto); com várias instâncias, o
 * contador iria para um armazenamento compartilhado (Redis, por exemplo).
 */
import type { RequestHandler } from 'express';

export function rateLimit({ windowMs, max }: { windowMs: number; max: number }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? 'desconhecido';
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      return next();
    }
    if (entry.count >= max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ error: 'Muitas requisições. Tente de novo em alguns minutos.' });
    }
    entry.count += 1;
    next();
  };
}
