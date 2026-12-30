import { describe, expect, it } from 'vitest';
import { buildQueries, toVisits } from '../../server/observability/appInsights';
import { ufOf } from '../../server/observability/places';
import { originFrom, toOrigin, visitLink } from '../../src/shared/telemetry/visitLink';

describe('consultas de observabilidade', () => {
  it('tira os meus navegadores de todas as consultas, e só conta quando eu peço', () => {
    for (const query of Object.values(buildQueries(7, false))) expect(query).toContain('user_Id !in (mine)');
    for (const query of Object.values(buildQueries(7, true))) expect(query).not.toContain('!in (mine)');
  });
});

describe('lugares', () => {
  it('reconhece o estado sem acento e em inglês', () => {
    expect(ufOf('Brazil', 'Sao Paulo')).toBe('SP');
    expect(ufOf('Brazil', 'Paraná')).toBe('PR');
    expect(ufOf('Brazil', 'Federal District')).toBe('DF');
  });
  it('não põe no Brasil o que é de fora nem inventa estado', () => {
    expect(ufOf('Portugal', 'Para')).toBeNull();
    expect(ufOf('Brazil', '')).toBeNull();
  });
});

describe('link de entrevista', () => {
  it('vai e volta com o mesmo nome', () => {
    const link = visitLink('https://site', 'iFood');
    expect(link).toBe('https://site/?origem=iFood');
    expect(originFrom(new URL(link).search)).toBe('iFood');
  });
  it('limpa acento, espaço e símbolo, também no que chega pelo endereço', () => {
    expect(toOrigin('  Banco Itaú & Cia. ')).toBe('Banco-Itau-Cia');
    expect(toOrigin('!!!')).toBe('');
    expect(toOrigin('a'.repeat(80))).toHaveLength(40);
    expect(originFrom('?origem=<b>x</b>')).toBe('b-x-b');
    expect(originFrom('?outro=1')).toBeNull();
  });
});

describe('lista de visitas', () => {
  const row = (user_Id: string, startedAt: string, extra = {}) => ({ user_Id, startedAt, endedAt: startedAt, viewCount: 1, screens: '["home"]', ...extra });
  it('dá a mesma letra ao mesmo navegador, a partir do mais antigo, e não expõe o id', () => {
    const visits = toVisits([row('id-1', '3'), row('id-2', '2'), row('id-1', '1')]);
    expect(visits.map((v) => v.visitor)).toEqual(['A', 'B', 'A']);
    expect(JSON.stringify(visits)).not.toContain('id-1');
  });
  it('mantém a ordem das telas e junta as repetidas em seguida', () => {
    const [visit] = toVisits([row('x', '1', { screens: '["home","rag","rag","home"]', isMine: true })]);
    expect(visit.screens).toEqual(['home', 'rag', 'home']);
    expect(visit.mine).toBe(true);
    expect(visit.origin).toBeNull();
    expect(toVisits([row('x', '1', { origin: 'iFood' })])[0].origin).toBe('iFood');
    expect(toVisits([row('x', '1', { screens: null })])[0].screens).toEqual([]);
  });
});
