/** O tamanho do chunk é guardado em caracteres; em tokens, vale a mesma estimativa usada nos chunks. */
export const CHARS_PER_TOKEN = 4;
export const MIN_CHUNK_CHARS = 300;
/** 650 tokens. */
export const MAX_CHUNK_CHARS = 2600;
/** 20% do maior chunk. */
export const MAX_OVERLAP_CHARS = 520;

export type SizeUnit = 'chars' | 'tokens';

export const toTokens = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);
export const toChars = (tokens: number) => tokens * CHARS_PER_TOKEN;
