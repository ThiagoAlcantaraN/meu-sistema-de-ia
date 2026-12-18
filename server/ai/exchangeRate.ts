/**
 * Cotação do dólar em reais para converter os custos.
 *
 * Fontes, em ordem:
 * 1. PTAX do Banco Central (API Olinda, oficial, sem chave): a taxa de venda do
 *    último boletim, publicado nos dias úteis.
 * 2. AwesomeAPI (sem chave), se o Banco Central não responder.
 * Se as duas falharem, vale a última cotação obtida; só sem nenhuma usa a
 * cotação de referência, e a tela avisa.
 */

const CACHE_MS = 30 * 60_000;
/** Depois de uma falha, espera antes de tentar de novo, para não martelar as APIs. */
const RETRY_MS = 60_000;
/** Usada só quando nenhuma fonte respondeu desde que o servidor subiu. */
const FALLBACK_RATE = 5.6;
const TIMEOUT_MS = 6000;

export interface ExchangeRate {
  rate: number;
  source: string;
  /** Data e hora da cotação, em ISO com o fuso de Brasília. */
  quotedAt: string | null;
  live: boolean;
  /** Por que cada fonte falhou, quando live é false. */
  detail?: string;
}

type Quote = Omit<ExchangeRate, 'live' | 'detail'>;

/** "2026-12-17 13:10:25.413193" (horário de Brasília) → ISO com -03:00. */
const brasiliaToIso = (value: string | undefined) => {
  const m = value?.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}-03:00` : null;
};

/** MM-DD-YYYY no fuso de Brasília, o formato de data da API Olinda. */
const olindaDate = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get('month')}-${get('day')}-${get('year')}`;
};

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function fromBancoCentral(): Promise<Quote> {
  // Janela de 10 dias cobre fim de semana e feriado; vem só o boletim mais recente.
  const end = new Date();
  const start = new Date(end.getTime() - 10 * 86_400_000);
  const url =
    'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/' +
    'CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)' +
    `?@dataInicial='${olindaDate(start)}'&@dataFinalCotacao='${olindaDate(end)}'` +
    '&$format=json&$orderby=dataHoraCotacao%20desc&$top=1';
  const data = (await getJson(url)) as { value?: { cotacaoVenda?: number; dataHoraCotacao?: string }[] };
  const last = data.value?.[0];
  const rate = Number(last?.cotacaoVenda);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('sem cotação no período');
  return { rate, source: 'Banco Central (PTAX venda)', quotedAt: brasiliaToIso(last?.dataHoraCotacao) };
}

async function fromAwesomeApi(): Promise<Quote> {
  const data = (await getJson('https://economia.awesomeapi.com.br/json/last/USD-BRL')) as {
    USDBRL?: { bid?: string; create_date?: string };
  };
  const rate = Number(data.USDBRL?.bid);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('resposta sem cotação');
  return { rate, source: 'AwesomeAPI', quotedAt: brasiliaToIso(data.USDBRL?.create_date) };
}

const SOURCES: [string, () => Promise<Quote>][] = [
  ['Banco Central', fromBancoCentral],
  ['AwesomeAPI', fromAwesomeApi],
];

let lastGood: Quote | null = null;
let checkedAt = 0;
let lastFailure: string | undefined;

export async function usdToBrl(): Promise<ExchangeRate> {
  const age = Date.now() - checkedAt;
  if (lastGood && age < CACHE_MS && !lastFailure) return { ...lastGood, live: true };
  if (lastFailure && age < RETRY_MS) return fallback(lastFailure);

  const errors: string[] = [];
  for (const [name, fetchQuote] of SOURCES) {
    try {
      lastGood = await fetchQuote();
      checkedAt = Date.now();
      lastFailure = undefined;
      return { ...lastGood, live: true };
    } catch (error) {
      errors.push(`${name}: ${(error as Error).name === 'TimeoutError' ? 'sem resposta em 6 s' : (error as Error).message}`);
    }
  }
  checkedAt = Date.now();
  lastFailure = errors.join(' · ');
  console.warn(`Cotação do dólar indisponível (${lastFailure})`);
  return fallback(lastFailure);
}

function fallback(detail: string): ExchangeRate {
  // A última cotação real ainda é melhor que a de referência.
  if (lastGood) return { ...lastGood, source: `${lastGood.source}, última obtida`, live: true, detail };
  return { rate: FALLBACK_RATE, source: 'cotação de referência (nenhuma API de câmbio respondeu)', quotedAt: null, live: false, detail };
}
