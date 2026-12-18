/**
 * Preços de tabela dos modelos usados pela pipeline, em dólar.
 * Fontes: anthropic.com/pricing e cohere.com/pricing (conferidos em 17/12/2026).
 * O custo de cada chamada usa os tokens e buscas que a própria API informa.
 */

export const PRICES_CHECKED_AT = '2026-12-17';

/** Claude: US$ por 1 milhão de tokens. */
const CLAUDE: Record<string, { input: number; output: number; cacheRead: number }> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-opus-4-7': { input: 5, output: 25, cacheRead: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01 },
};

/** Cohere embed: US$ por 1 milhão de tokens de entrada. */
const COHERE_EMBED: Record<string, number> = { 'embed-v4.0': 0.12 };

/** Cohere rerank: US$ por 1.000 buscas (uma busca = 1 pergunta + até 100 trechos). */
const COHERE_RERANK: Record<string, number> = { 'rerank-v3.5': 2, 'rerank-v4.0-fast': 2, 'rerank-v4.0-pro': 2.5 };

/** O modelo que faria tudo sozinho na comparação "sem roteamento". */
export const BASELINE_MODEL = 'claude-opus-5-5';

const claudePrice = (model: string) =>
  CLAUDE[model] ?? CLAUDE[Object.keys(CLAUDE).find((m) => model.startsWith(m)) ?? BASELINE_MODEL];

export function claudeCost(
  model: string,
  usage: { inputTokens: number; outputTokens: number; cacheWriteTokens?: number; cacheReadTokens?: number }
) {
  const p = claudePrice(model);
  return (
    (usage.inputTokens * p.input +
      usage.outputTokens * p.output +
      (usage.cacheWriteTokens ?? 0) * p.input * 1.25 +
      (usage.cacheReadTokens ?? 0) * p.cacheRead) /
    1_000_000
  );
}

export const embedCost = (model: string, tokens: number) => (tokens * (COHERE_EMBED[model] ?? 0.12)) / 1_000_000;

export const rerankCost = (model: string, searches: number) => (searches * (COHERE_RERANK[model] ?? 2)) / 1000;

/** Tabela mostrada na tela, ao lado dos custos. */
export const PRICE_TABLE = [
  { model: 'embed-v4.0', provider: 'Cohere', unit: '1M tokens', price: COHERE_EMBED['embed-v4.0'] },
  { model: 'rerank-v3.5', provider: 'Cohere', unit: '1.000 buscas', price: COHERE_RERANK['rerank-v3.5'] },
  { model: 'claude-opus-5-5 (entrada)', provider: 'Anthropic', unit: '1M tokens', price: CLAUDE['claude-opus-5-5'].input },
  { model: 'claude-opus-5-5 (saída)', provider: 'Anthropic', unit: '1M tokens', price: CLAUDE['claude-opus-5-5'].output },
];
