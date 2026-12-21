/**
 * Limite simples de requisições por IP, em memória. Suficiente para uma
 * instância só (o App Service deste projeto); com várias instâncias, o
 * contador iria para um armazenamento compartilhado (Redis, por exemplo).
 */
import type { Request, RequestHandler } from 'express';

/** IP do cliente sem a porta: o proxy do App Service manda "ip:porta" no X-Forwarded-For. */
export function clientIp(req: Request): string {
  const ip = req.ip ?? '';
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/.exec(ip);
  if (v4) return v4[1];
  const v6 = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  return v6 ? v6[1] : ip || 'desconhecido';
}

export function rateLimit({ windowMs, max }: { windowMs: number; max: number }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = clientIp(req);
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
