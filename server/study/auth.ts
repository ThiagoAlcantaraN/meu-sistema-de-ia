/**
 * Acesso à área de estudo.
 *
 * A senha só existe na variável de ambiente STUDY_PASSWORD (no .env local e nas
 * configurações do App Service): nunca no código nem no navegador. O login
 * devolve um token assinado com HMAC que vale 12 horas; trocar a senha invalida
 * todos os tokens, porque a chave da assinatura deriva dela.
 *
 * Com STUDY_ACCOUNT_ID, o token também diz de quem é a senha. As rotas de estudo
 * não olham esse campo: tokens sem ele continuam valendo.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { config } from '../config';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest();
const signingKey = () => sha256(`study-session:${config.studyPassword}`);
const sign = (payload: string) => createHmac('sha256', signingKey()).update(payload).digest('base64url');

export const studyConfigured = () => config.studyPassword.length > 0;

/** Compara pelo hash para o tempo não depender de quantos caracteres batem. */
export function passwordMatches(candidate: string): boolean {
  if (!studyConfigured()) return false;
  return timingSafeEqual(sha256(candidate), sha256(config.studyPassword));
}

export function issueToken(now = Date.now()): { token: string; expiresAt: string } {
  const exp = now + TOKEN_TTL_MS;
  const body = config.studyAccountId ? { exp, sub: config.studyAccountId } : { exp };
  const payload = Buffer.from(JSON.stringify(body)).toString('base64url');
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(exp).toISOString() };
}

/** O que o token diz, se a assinatura e a validade estiverem certas. `account` é null em token sem conta. */
export function sessionOf(token: string | undefined, now = Date.now()): { account: string | null } | null {
  if (!token || !studyConfigured()) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { exp, sub } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp: number; sub?: unknown };
    if (typeof exp !== 'number' || exp <= now) return null;
    return { account: typeof sub === 'string' && sub ? sub : null };
  } catch {
    return null;
  }
}

export const tokenIsValid = (token: string | undefined, now = Date.now()): boolean => sessionOf(token, now) !== null;

export function bearerToken(req: Request): string | undefined {
  const header = req.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : undefined;
}

/** Rotas de estudo só respondem com um token válido no cabeçalho Authorization. */
export const requireStudy: RequestHandler = (req, res, next) => {
  if (!tokenIsValid(bearerToken(req))) return res.status(401).json({ error: 'Entre de novo para estudar.' });
  next();
};
