/**
 * Quanto cada pessoa pode gastar com a pipeline. O site é público e cada
 * análise de documento ou rodada de avaliação chama a Cohere e o Claude:
 *
 * - com o login do dono: até 5 por dia de cada tipo (se a senha vazar, o gasto para aí);
 * - sem login: uma única vez por visitante, e no máximo 7 por dia somando todos.
 *
 * O visitante é reconhecido pelo IP, guardado só como HMAC. A contagem fica no
 * banco, porque o App Service reinicia e um contador em memória zeraria.
 */
import { createHmac } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { config } from '../config';
import { clientIp } from '../http/rateLimit';
import { pool } from '../db/pool';
import { tokenIsValid } from '../study/auth';

export type QuotaKind = 'document' | 'evals';

export const QUOTA_LIMITS = { ownerPerDay: 5, visitorsPerDay: 7 } as const;

const WHAT: Record<QuotaKind, { one: string; many: string }> = {
  document: { one: 'análise de documento', many: 'análises de documento' },
  evals: { one: 'rodada de avaliação', many: 'rodadas de avaliação' },
};

export interface Actor {
  owner: boolean;
  /** HMAC do IP; vazio para o dono. */
  visitor: string;
}

export interface QuotaState {
  allowed: boolean;
  /** Quantas ainda dá para fazer: hoje, para o dono; nesta visita, para o visitante. */
  left: number;
  message: string;
}

export function actorOf(req: Request): Actor {
  const header = req.get('authorization') ?? '';
  if (header.startsWith('Bearer ') && tokenIsValid(header.slice(7))) return { owner: true, visitor: '' };
  const key = `rag-quota:${config.studyPassword || 'local'}`;
  return { owner: false, visitor: createHmac('sha256', key).update(clientIp(req)).digest('base64url') };
}

/** O dia em Brasília: o limite diário vira à meia-noite daqui, não do servidor. */
export const quotaDay = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);

type Queryable = { query: <R extends Record<string, unknown>>(sql: string, params: unknown[]) => Promise<{ rows: R[] }> };

async function stateOf(db: Queryable, kind: QuotaKind, actor: Actor, day: string): Promise<QuotaState> {
  const what = WHAT[kind];
  if (actor.owner) {
    const { rows } = await db.query<{ n: string }>(
      'SELECT count(*) AS n FROM rag.quota_uses WHERE kind = $1 AND owner AND day = $2',
      [kind, day]
    );
    const left = Math.max(0, QUOTA_LIMITS.ownerPerDay - Number(rows[0].n));
    return {
      allowed: left > 0,
      left,
      message: left > 0
        ? `Com o seu login: ${left} de ${QUOTA_LIMITS.ownerPerDay} ${what.many} hoje.`
        : `Você já fez as ${QUOTA_LIMITS.ownerPerDay} ${what.many} de hoje. Amanhã libera de novo.`,
    };
  }
  const { rows } = await db.query<{ mine: string; site: string }>(
    `SELECT count(*) FILTER (WHERE visitor = $2) AS mine,
            count(*) FILTER (WHERE day = $3) AS site
       FROM rag.quota_uses WHERE kind = $1 AND NOT owner`,
    [kind, actor.visitor, day]
  );
  const siteLeft = Math.max(0, QUOTA_LIMITS.visitorsPerDay - Number(rows[0].site));
  if (Number(rows[0].mine) > 0) {
    return { allowed: false, left: 0, message: `Você já fez a sua ${what.one}. O exemplo pronto continua aberto para explorar.` };
  }
  if (siteLeft === 0) {
    return { allowed: false, left: 0, message: `O site já fez as ${QUOTA_LIMITS.visitorsPerDay} ${what.many} de hoje. Amanhã libera de novo.` };
  }
  return { allowed: true, left: 1, message: `Você pode fazer 1 ${what.one}. Hoje ainda restam ${siteLeft} de ${QUOTA_LIMITS.visitorsPerDay} no site.` };
}

export async function quotaStatus(actor: Actor, now = new Date()): Promise<Record<QuotaKind, QuotaState>> {
  if (!pool) throw new Error('DATABASE_URL não configurada no servidor.');
  const day = quotaDay(now);
  const [document, evals] = await Promise.all([stateOf(pool, 'document', actor, day), stateOf(pool, 'evals', actor, day)]);
  return { document, evals };
}

export type QuotaTicket = { ok: true; id: string; release: () => Promise<void> } | { ok: false; message: string };

/** Devolve um uso reservado: a chamada falhou ou não gastou nada. */
export async function releaseQuota(id: string | null) {
  if (id) await pool!.query('DELETE FROM rag.quota_uses WHERE id = $1', [id]);
}

/**
 * Reserva um uso antes da chamada paga. Uma trava no banco impede que dois
 * pedidos ao mesmo tempo passem do limite. Se a chamada falhar ou não gastar
 * nada, `release` devolve o uso.
 */
export async function takeQuota(kind: QuotaKind, actor: Actor, now = new Date()): Promise<QuotaTicket> {
  if (!pool) throw new Error('DATABASE_URL não configurada no servidor.');
  const day = quotaDay(now);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('rag.quota_uses'))");
    const state = await stateOf(client, kind, actor, day);
    if (!state.allowed) {
      await client.query('ROLLBACK');
      return { ok: false, message: state.message };
    }
    const { rows } = await client.query<{ id: string }>(
      'INSERT INTO rag.quota_uses (kind, owner, visitor, day) VALUES ($1, $2, $3, $4) RETURNING id',
      [kind, actor.owner, actor.owner ? null : actor.visitor, day]
    );
    await client.query('COMMIT');
    const id = rows[0].id;
    return { ok: true, id, release: () => releaseQuota(id) };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Mexer no que já está no banco (apagar, tirar da consulta, reindexar, limpar os custos) só com o login do dono. */
export const requireOwner: RequestHandler = (req, res, next) => {
  if (!actorOf(req).owner) {
    return res.status(403).json({ error: 'Só o dono do site altera o que já está no banco. Envie um documento seu para testar.' });
  }
  next();
};
