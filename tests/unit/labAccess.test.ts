/** Quem entra no laboratório, e a prova de que o login de Estudos continua igual. */
import { createHash, createHmac } from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Cada caso importa o servidor inteiro de novo, com outro ambiente: a primeira vez demora.
vi.setConfig({ testTimeout: 30_000 });

const HOUR = 3_600_000;
/** Assina como o servidor, com o conteúdo que o teste quiser. */
const token = (body: object, password = 'senha-dos-testes') => {
  const key = createHash('sha256').update(`study-session:${password}`).digest();
  const payload = Buffer.from(JSON.stringify(body)).toString('base64url');
  return `${payload}.${createHmac('sha256', key).update(payload).digest('base64url')}`;
};
const exp = () => Date.now() + HOUR;

const ROUTES = [
  ['get', '/api/lab/status'],
  ['get', '/api/lab/state'],
  ['post', '/api/lab/simulations'],
  ['post', '/api/lab/stop'],
  ['post', '/api/lab/documents/calendario/changed'],
  ['post', '/api/lab/cache/clear'],
  ['get', '/api/lab/rota-que-ainda-nao-existe'],
] as const;

async function app(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const { createApp } = await import('../../server/app');
  return createApp();
}
const call = (server: Awaited<ReturnType<typeof app>>, [method, path]: (typeof ROUTES)[number], bearer?: string) => {
  const test = request(server)[method](path);
  return bearer ? test.set('Authorization', `Bearer ${bearer}`) : test;
};

afterEach(() => vi.unstubAllEnvs());

describe('acesso ao laboratório', () => {
  it.each(ROUTES)('%s %s: 401 sem login, 403 para outra conta', async (method, path) => {
    const server = await app();
    const route = [method, path] as (typeof ROUTES)[number];
    expect((await call(server, route)).status).toBe(401);
    expect((await call(server, route, token({ exp: Date.now() - 1, sub: 'conta-de-teste' }))).status).toBe(401);
    expect((await call(server, route, token({ exp: exp(), sub: 'conta-de-teste' }, 'outra-senha'))).status).toBe(401);
    expect((await call(server, route, token({ exp: exp(), sub: 'outra-conta' }))).status).toBe(403);
    // Login de antes da mudança: vale em Estudos, mas não diz de quem é.
    expect((await call(server, route, token({ exp: exp() }))).status).toBe(403);
  });

  it('a minha conta entra, pelo login de verdade', async () => {
    const server = await app();
    const login = await request(server).post('/api/study/login').send({ password: 'senha-dos-testes' });
    expect((await call(server, ROUTES[0], login.body.token)).body.enabled).toBe(true);
  });

  it('sem LAB_ALLOWED_ACCOUNT, ninguém entra', async () => {
    const server = await app({ LAB_ALLOWED_ACCOUNT: '', STUDY_ACCOUNT_ID: '' });
    expect((await call(server, ROUTES[0], token({ exp: exp() }))).status).toBe(403);
    expect((await call(server, ROUTES[0], token({ exp: exp(), sub: '' }))).status).toBe(403);
  });

  it('desligado por padrão, também em produção', async () => {
    const mine = token({ exp: exp(), sub: 'conta-de-teste' });
    const environments: Record<string, string>[] = [{ LAB_ENABLED: '' }, { LAB_ENABLED: '', NODE_ENV: 'production' }];
    for (const env of environments) {
      const server = await app(env);
      for (const route of ROUTES) expect((await call(server, route, mine)).status).toBe(404);
    }
  });

  it('ligado em produção, continua só para a minha conta', async () => {
    const server = await app({ NODE_ENV: 'production' });
    for (const route of ROUTES) {
      expect((await call(server, route)).status).toBe(401);
      expect((await call(server, route, token({ exp: exp(), sub: 'outra-conta' }))).status).toBe(403);
    }
    expect((await call(server, ROUTES[0], token({ exp: exp(), sub: 'conta-de-teste' }))).status).toBe(200);
  });

  it('recusa opções fora da lista', async () => {
    const server = await app();
    const mine = token({ exp: exp(), sub: 'conta-de-teste' });
    const valid = { size: 10, workers: 1, useQueue: true, useCache: true, spread: false, minSimilarity: 0.6, ttlSeconds: 60 };
    const invalid = [
      { size: 1_000_000 },
      { workers: 50 },
      { useQueue: undefined },
      { useCache: 'sim' },
      { minSimilarity: 0.1 },
      { minSimilarity: null },
      { ttlSeconds: 0 },
    ];
    for (const body of invalid.map((change) => ({ ...valid, ...change }))) {
      const res = await request(server).post('/api/lab/simulations').set('Authorization', `Bearer ${mine}`).send(body);
      expect(res.status).toBe(400);
    }
  });
});

describe('o login atual de Estudos', () => {
  it('aceita tanto o token antigo, sem conta, quanto o novo', async () => {
    const server = await app();
    const login = await request(server).post('/api/study/login').send({ password: 'senha-dos-testes' });
    for (const bearer of [token({ exp: exp() }), login.body.token]) {
      expect((await request(server).get('/api/study/check').set('Authorization', `Bearer ${bearer}`)).status).toBe(200);
    }
    expect((await request(server).get('/api/study/check')).status).toBe(401);
    expect((await request(server).post('/api/study/login').send({ password: 'errada' })).status).toBe(401);
  });

  it('sem STUDY_ACCOUNT_ID, como em produção hoje, o token sai idêntico ao de antes', async () => {
    vi.resetModules();
    vi.stubEnv('STUDY_ACCOUNT_ID', '');
    const { issueToken } = await import('../../server/study/auth');
    const now = 1_800_000_000_000;
    expect(issueToken(now).token).toBe(token({ exp: now + 12 * HOUR }));
  });
});
