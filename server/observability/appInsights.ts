/**
 * Lê as métricas do front-end no Azure Application Insights (consultas KQL).
 *
 * Nenhuma chave: em produção o servidor pede um token com a identidade
 * gerenciada do App Service, que precisa do papel Monitoring Reader no recurso.
 */
import { config } from '../config';
import { ufOf } from './places';

const API = 'https://api.applicationinsights.io';

export const PERIODS = [7, 30] as const;
export type Period = (typeof PERIODS)[number];

export interface ObservabilityMetrics {
  totals: { users: number; sessions: number; views: number; errors: number; calls: number; failedCalls: number };
  days: Array<{ day: string; views: number; users: number }>;
  screens: Array<{ name: string; views: number; users: number }>;
  calls: Array<{ name: string; count: number; failed: number; avgMs: number; p95Ms: number }>;
  errors: Array<{ message: string; count: number; lastAt: string }>;
  /** Uma linha por sessão, da mais nova para a mais antiga. */
  visits: Array<{
    startedAt: string;
    endedAt: string;
    /** A, B, C… na ordem em que apareceram no período: a mesma letra é o mesmo navegador. */
    visitor: string;
    mine: boolean;
    /** Nome do link de entrevista que trouxe a visita. */
    origin: string | null;
    city: string;
    state: string;
    country: string;
    device: string;
    views: number;
    screens: string[];
  }>;
  /** Visitas por lugar; uf só existe no Brasil. */
  places: Array<{ uf: string | null; city: string; state: string; country: string; sessions: number }>;
}

/** O que ainda falta no ambiente para a tela ter dados; null quando está pronto. */
export type MissingSetup = 'app-id' | 'identity' | null;

export class AppInsightsError extends Error {}

export function missingSetup(): MissingSetup {
  if (!config.appInsightsAppId) return 'app-id';
  if (!process.env.IDENTITY_ENDPOINT || !process.env.IDENTITY_HEADER) return 'identity';
  return null;
}

// Os dias seguem o horário de Brasília (UTC-3).
const DAY = `format_datetime(startofday(timestamp - 3h), 'yyyy-MM-dd')`;

/** Navegadores que já entraram com a senha. O prazo é maior que o da tela, para a marca valer nas visitas antigas. */
const MINE = `let mine = union pageViews, customEvents
      | where timestamp > ago(90d) and tostring(customDimensions.dono) == 'sim' and isnotempty(user_Id)
      | distinct user_Id;`;

export function buildQueries(days: Period, includeMine: boolean) {
  const period = `timestamp > startofday(now() - 3h) + 3h - ${days - 1}d and client_Type == 'Browser'`;
  const since = includeMine ? period : `${period} and user_Id !in (mine)`;
  const queries = {
    visits: `pageViews | where ${since}
      | summarize users = dcount(user_Id), sessions = dcount(session_Id), viewCount = sum(itemCount)`,
    days: `pageViews | where ${since}
      | summarize viewCount = sum(itemCount), users = dcount(user_Id) by day = ${DAY}`,
    screens: `pageViews | where ${since}
      | summarize viewCount = sum(itemCount), users = dcount(user_Id) by name
      | top 10 by viewCount`,
    callTotals: `dependencies | where ${since}
      | summarize calls = sum(itemCount), failedCalls = sumif(itemCount, tostring(success) =~ 'false')`,
    // IDs no caminho viram ":id", para a mesma rota não aparecer em várias linhas.
    calls: `dependencies | where ${since}
      | extend route = replace_regex(tostring(split(name, '?')[0]), '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}', ':id')
      | summarize calls = sum(itemCount), failed = sumif(itemCount, tostring(success) =~ 'false'), avgMs = avg(duration), p95Ms = percentile(duration, 95) by route
      | top 10 by calls`,
    errorTotals: `exceptions | where ${since} | summarize errors = sum(itemCount)`,
    errors: `exceptions | where ${since}
      | summarize occurrences = sum(itemCount), lastAt = max(timestamp) by message = substring(coalesce(outerMessage, type), 0, 200)
      | top 10 by occurrences`,
    // O lugar vem do IP, que o Application Insights descarta em seguida: ele nunca fica guardado.
    sessions: `pageViews | where ${since}
      | order by timestamp asc
      | summarize startedAt = min(timestamp), endedAt = max(timestamp), viewCount = sum(itemCount), screens = make_list(name, 50), origin = max(tostring(customDimensions.origem)),
          take_any(client_City, client_StateOrProvince, client_CountryOrRegion, client_OS, client_Browser) by session_Id, user_Id
      | extend isMine = user_Id in (mine)
      | top 50 by startedAt`,
    places: `pageViews | where ${since}
      | summarize take_any(client_City, client_StateOrProvince, client_CountryOrRegion) by session_Id
      | summarize sessionCount = count() by client_City, client_StateOrProvince, client_CountryOrRegion
      | order by sessionCount desc`,
  };
  return Object.fromEntries(Object.entries(queries).map(([name, query]) => [name, `${MINE}\n${query}`])) as typeof queries;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 5 * 60_000) return cachedToken.value;
  const url = new URL(process.env.IDENTITY_ENDPOINT!);
  url.searchParams.set('resource', API);
  url.searchParams.set('api-version', '2019-08-01');
  const res = await fetch(url, {
    headers: { 'X-IDENTITY-HEADER': process.env.IDENTITY_HEADER! },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new AppInsightsError(`A identidade gerenciada não devolveu o token (${res.status}).`);
  const body = (await res.json()) as { access_token: string; expires_on: string };
  cachedToken = { value: body.access_token, expiresAt: Number(body.expires_on) * 1000 };
  return cachedToken.value;
}

type Row = Record<string, unknown>;

async function runQuery(token: string, query: string): Promise<Row[]> {
  const res = await fetch(`${API}/v1/apps/${config.appInsightsAppId}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 401 || res.status === 403) {
    // O papel pode ter acabado de ser dado: o próximo pedido busca um token novo.
    cachedToken = null;
    throw new AppInsightsError('O servidor não tem permissão de leitura. Dê o papel Monitoring Reader à identidade do App Service.');
  }
  if (res.status === 404) throw new AppInsightsError('O Application Insights não encontrou o recurso. Confira o APPINSIGHTS_APP_ID.');
  if (!res.ok) throw new AppInsightsError(`O Application Insights respondeu ${res.status}.`);
  const { tables } = (await res.json()) as { tables: Array<{ columns: Array<{ name: string }>; rows: unknown[][] }> };
  const [table] = tables;
  return table.rows.map((row) => Object.fromEntries(table.columns.map((c, i) => [c.name, row[i]])));
}

const num = (value: unknown) => Number(value) || 0;

/** Dias sem visita não vêm na consulta: entram aqui com zero. */
function fillDays(rows: Row[], days: Period): ObservabilityMetrics['days'] {
  const byDay = new Map(rows.map((r) => [String(r.day), r]));
  const nowInBrasilia = Date.now() - 3 * 3_600_000;
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(nowInBrasilia - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const row = byDay.get(day);
    return { day, views: num(row?.viewCount), users: num(row?.users) };
  });
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

const letter = (index: number): string => (index < 26 ? '' : letter(Math.floor(index / 26) - 1)) + String.fromCharCode(65 + (index % 26));

/** A consulta traz a lista como texto JSON. Telas repetidas em seguida contam uma vez só no caminho. */
function screenPath(value: unknown): string[] {
  try {
    const names = (typeof value === 'string' ? JSON.parse(value) : value) as unknown[];
    return names.map(String).filter((name, i, all) => name !== all[i - 1]);
  } catch {
    return [];
  }
}

export function toVisits(rows: Row[]): ObservabilityMetrics['visits'] {
  const letters = new Map<string, string>();
  for (const row of [...rows].reverse()) {
    const id = text(row.user_Id);
    if (!letters.has(id)) letters.set(id, letter(letters.size));
  }
  return rows.map((row) => ({
    startedAt: text(row.startedAt),
    endedAt: text(row.endedAt),
    visitor: letters.get(text(row.user_Id))!,
    mine: row.isMine === true || row.isMine === 1,
    origin: text(row.origin) || null,
    city: text(row.client_City),
    state: text(row.client_StateOrProvince),
    country: text(row.client_CountryOrRegion),
    device: [text(row.client_OS), text(row.client_Browser)].filter(Boolean).join(' · '),
    views: num(row.viewCount),
    screens: screenPath(row.screens),
  }));
}

export async function loadMetrics(days: Period, includeMine: boolean): Promise<ObservabilityMetrics> {
  const token = await accessToken();
  const q = buildQueries(days, includeMine);
  const [visits, dayRows, screens, callTotals, calls, errorTotals, errors, sessions, places] = await Promise.all(
    [q.visits, q.days, q.screens, q.callTotals, q.calls, q.errorTotals, q.errors, q.sessions, q.places].map((query) => runQuery(token, query))
  );
  return {
    totals: {
      users: num(visits[0]?.users),
      sessions: num(visits[0]?.sessions),
      views: num(visits[0]?.viewCount),
      errors: num(errorTotals[0]?.errors),
      calls: num(callTotals[0]?.calls),
      failedCalls: num(callTotals[0]?.failedCalls),
    },
    days: fillDays(dayRows, days),
    screens: screens.map((r) => ({ name: String(r.name), views: num(r.viewCount), users: num(r.users) })),
    calls: calls.map((r) => ({
      name: String(r.route),
      count: num(r.calls),
      failed: num(r.failed),
      avgMs: num(r.avgMs),
      p95Ms: num(r.p95Ms),
    })),
    errors: errors.map((r) => ({ message: String(r.message), count: num(r.occurrences), lastAt: String(r.lastAt) })),
    visits: toVisits(sessions),
    places: places.map((r) => ({
      uf: ufOf(text(r.client_CountryOrRegion), text(r.client_StateOrProvince)),
      city: text(r.client_City),
      state: text(r.client_StateOrProvince),
      country: text(r.client_CountryOrRegion),
      sessions: num(r.sessionCount),
    })),
  };
}
