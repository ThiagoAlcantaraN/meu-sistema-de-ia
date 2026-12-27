/**
 * Preparação de texto para a busca lexical do Postgres.
 * O texto indexado e a pergunta passam pela mesma normalização (minúsculas,
 * sem acentos), e o dicionário 'portuguese' do banco faz o stemming.
 */

const STOP_WORDS = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'por', 'para', 'com', 'sem', 'sobre', 'e', 'ou', 'que', 'qual', 'quais', 'como', 'onde', 'quando',
  'quem', 'se', 'ao', 'aos', 'pelo', 'pela', 'este', 'esta', 'esse', 'essa', 'isso', 'sao', 'ser',
  'tem', 'ter', 'mais', 'muito', 'nao', 'entre', 'deve', 'devem', 'cada', 'existe', 'existem',
]);

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Termos da pergunta que vão para a busca lexical. */
export function queryTerms(query: string): string[] {
  return Array.from(new Set(normalizeText(query).split(' ').filter((t) => t.length > 2 && !STOP_WORDS.has(t))));
}

/**
 * Monta o argumento de to_tsquery com OU entre os termos: um chunk que tem só
 * parte das palavras ainda entra, e o ts_rank_cd ordena pelos que têm mais.
 * Os termos só têm [a-z0-9], então não há como injetar operadores.
 */
export const toOrTsQuery = (terms: string[]) => terms.join(' | ');
