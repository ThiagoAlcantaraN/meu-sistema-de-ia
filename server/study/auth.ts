/**
 * Acesso à área de estudo.
 *
 * A senha só existe na variável de ambiente STUDY_PASSWORD (no .env local e nas
 * configurações do App Service): nunca no código nem no navegador. O login
 * devolve um token assinado com HMAC que vale 12 horas; trocar a senha invalida
 * todos os tokens, porque a chave da assinatura deriva dela.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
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
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(exp).toISOString() };
}

export function tokenIsValid(token: string | undefined, now = Date.now()): boolean {
  if (!token || !studyConfigured()) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp: number };
    return typeof exp === 'number' && exp > now;
  } catch {
    return false;
  }
}

/** Rotas de estudo só respondem com um token válido no cabeçalho Authorization. */
export const requireStudy: RequestHandler = (req, res, next) => {
  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!tokenIsValid(token)) return res.status(401).json({ error: 'Entre de novo para estudar.' });
  next();
};
