/**
 * As APIs puras, chamadas do jeito que elas são: URL, status HTTP e corpo cru.
 * A tela mostra isso na etapa "A API pura"; as tools (tools.ts) traduzem.
 */

const TIMEOUT_MS = 8000;

export interface RawCall {
  method: 'GET';
  url: string;
  status: number;
  contentType: string;
  /** JSON quando a API devolve JSON; senão, o começo do texto. */
  body: unknown;
  ms: number;
}

async function rawGet(url: string): Promise<RawCall> {
  const started = performance.now();
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const contentType = response.headers.get('content-type') ?? '';
  const text = await response.text();
  let body: unknown = text.slice(0, 600);
  if (contentType.includes('json')) {
    try {
      body = JSON.parse(text);
    } catch {
      /* fica o texto */
    }
  }
  return { method: 'GET', url, status: response.status, contentType, body, ms: Math.round(performance.now() - started) };
}

/** ViaCEP: https://viacep.com.br — gratuita, sem chave. */
export const viaCepUrl = (cep: string) => `https://viacep.com.br/ws/${encodeURIComponent(cep)}/json/`;
export const callViaCep = (cep: string) => rawGet(viaCepUrl(cep));

/** Data no formato da API Olinda do Banco Central: MM-DD-AAAA. */
export function olindaDate(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get('month')}-${get('day')}-${get('year')}`;
}

const OLINDA = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/';

/** PTAX de um dia (MM-DD-AAAA). Fim de semana e feriado voltam com a lista vazia. */
export const ptaxDayUrl = (mmddyyyy: string) =>
  `${OLINDA}CotacaoDolarDia(dataCotacao=@dataCotacao)?@dataCotacao='${mmddyyyy}'&$format=json`;

/** O boletim PTAX mais recente: pede um período de 10 dias e fica com o último. */
export function ptaxLatestUrl(now = new Date()) {
  const start = new Date(now.getTime() - 10 * 86_400_000);
  return (
    `${OLINDA}CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)` +
    `?@dataInicial='${olindaDate(start)}'&@dataFinalCotacao='${olindaDate(now)}'` +
    '&$format=json&$orderby=dataHoraCotacao%20desc&$top=1'
  );
}

export const callPtax = (url: string) => rawGet(url);
