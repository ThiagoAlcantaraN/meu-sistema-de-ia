/**
 * Cotação do dólar em reais, da AwesomeAPI (economia.awesomeapi.com.br), sem
 * chave. Fica em cache por 10 minutos; se a API não responder, usa uma cotação
 * de referência e a tela avisa.
 */

const URL = 'https://economia.awesomeapi.com.br/json/last/USD-BRL';
const CACHE_MS = 10 * 60_000;
/** Usada só quando a API de câmbio não responde. */
const FALLBACK_RATE = 5.6;

export interface ExchangeRate {
  rate: number;
  source: string;
  quotedAt: string | null;
  live: boolean;
}

let cached: { value: ExchangeRate; at: number } | null = null;

export async function usdToBrl(): Promise<ExchangeRate> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  try {
    const response = await fetch(URL, { signal: AbortSignal.timeout(5000) });
    const data = (await response.json()) as { USDBRL?: { bid?: string; create_date?: string } };
    const rate = Number(data.USDBRL?.bid);
    if (!response.ok || !Number.isFinite(rate) || rate <= 0) throw new Error('resposta inválida');
    const value = { rate, source: 'AwesomeAPI', quotedAt: data.USDBRL?.create_date ?? null, live: true };
    cached = { value, at: Date.now() };
    return value;
  } catch {
    return { rate: FALLBACK_RATE, source: 'cotação de referência (a API de câmbio não respondeu)', quotedAt: null, live: false };
  }
}
