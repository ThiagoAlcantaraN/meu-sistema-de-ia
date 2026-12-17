import { isChunkAuthorized } from '../../../shared/rbac/accessControl';
import type { AccessProfile, DocumentChunk } from '../../../shared/types/domain';

/**
 * Busca híbrida da pipeline: busca lexical (BM25, por palavras) + busca por
 * embeddings (similaridade de cosseno), fundidas por Reciprocal Rank Fusion.
 *
 * Os embeddings aqui são gerados localmente por feature hashing (palavras e
 * trigramas de caracteres em um vetor de EMBEDDING_DIMS posições). Não são
 * semânticos como os de um modelo treinado, mas têm o mesmo formato e permitem
 * mostrar a busca vetorial funcionando no navegador, sem chave de API.
 */

export const EMBEDDING_DIMS = 256;

const STOP_WORDS_PT = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das',
  'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'com', 'sem', 'sob', 'sobre',
  'e', 'ou', 'que', 'qual', 'quais', 'como', 'onde', 'quando', 'quem', 'se',
  'ao', 'aos', 'pelo', 'pela', 'pelos', 'pelas', 'este', 'esta', 'esse', 'essa',
  'isso', 'aquilo', 'sao', 'foi', 'ser', 'estar', 'tem', 'ter', 'mais', 'menos',
  'muito', 'nao', 'sim', 'entre', 'deve', 'devem', 'cada',
]);

/** Palavras normalizadas (sem acento, minúsculas, sem stop words). */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS_PT.has(token));
}

/** Hash FNV-1a de 32 bits. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Vetor normalizado (norma 1) do texto. Cada palavra e cada trigrama de
 * caracteres soma (ou subtrai, conforme o hash) numa posição do vetor; os
 * trigramas aproximam variações da mesma palavra ("criptografia" e "criptografado").
 */
export function embedText(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMS).fill(0);
  const add = (feature: string, weight: number) => {
    const h = hash(feature);
    vector[h % EMBEDDING_DIMS] += h & 0x80000000 ? -weight : weight;
  };
  for (const token of tokenize(text)) {
    add(`w:${token}`, 1);
    const padded = `^${token}$`;
    for (let i = 0; i + 3 <= padded.length; i++) add(`t:${padded.slice(i, i + 3)}`, 0.35);
  }
  const norm = Math.hypot(...vector) || 1;
  return vector.map((v) => v / norm);
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot; // os vetores já têm norma 1
}

export interface RankedChunk {
  chunk: DocumentChunk;
  score: number;
  rank: number;
}

export interface LexicalHit extends RankedChunk {
  matchedTerms: string[];
}

export interface FusedHit {
  chunk: DocumentChunk;
  score: number;
  rank: number;
  lexicalRank: number | null;
  vectorRank: number | null;
}

export interface HybridSearchResult {
  queryTerms: string[];
  queryVector: number[];
  /** Chunks que o perfil pode ler (o RBAC é aplicado antes de qualquer busca). */
  searchable: number;
  blockedByRbac: number;
  lexical: LexicalHit[];
  vector: RankedChunk[];
  fused: FusedHit[];
}

const BM25_K1 = 1.2;
const BM25_B = 0.75;
/** Constante do Reciprocal Rank Fusion (valor usual na literatura). */
export const RRF_K = 60;

function bm25(queryTerms: string[], chunks: DocumentChunk[]): LexicalHit[] {
  const docs = chunks.map((chunk) => tokenize(`${chunk.metadata.sectionHeading} ${chunk.content}`));
  const avgLength = docs.reduce((acc, d) => acc + d.length, 0) / Math.max(1, docs.length);
  const docFreq = new Map<string, number>();
  for (const doc of docs) for (const term of new Set(doc)) docFreq.set(term, (docFreq.get(term) ?? 0) + 1);

  return chunks
    .map((chunk, i) => {
      const doc = docs[i];
      let score = 0;
      const matchedTerms: string[] = [];
      for (const term of queryTerms) {
        const freq = doc.filter((t) => t === term).length;
        if (freq === 0) continue;
        matchedTerms.push(term);
        const df = docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
        score += (idf * freq * (BM25_K1 + 1)) / (freq + BM25_K1 * (1 - BM25_B + (BM25_B * doc.length) / avgLength));
      }
      return { chunk, score, matchedTerms, rank: 0 };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((hit, index) => ({ ...hit, rank: index + 1 }));
}

/** Busca híbrida com pré-filtro de RBAC. */
export function hybridSearch(
  query: string,
  chunks: DocumentChunk[],
  userProfile: AccessProfile,
  limit = 8
): HybridSearchResult {
  const allowed = chunks.filter((c) => isChunkAuthorized(userProfile, c.metadata.accessProfile));
  const queryTerms = Array.from(new Set(tokenize(query)));
  const queryVector = embedText(query);

  const lexical = queryTerms.length ? bm25(queryTerms, allowed) : [];
  const vector = queryTerms.length
    ? allowed
        .map((chunk) => ({ chunk, score: cosine(queryVector, embedText(chunk.content)), rank: 0 }))
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((hit, index) => ({ ...hit, rank: index + 1 }))
    : [];

  // Reciprocal Rank Fusion: soma 1/(k + posição) de cada lista em que o chunk aparece.
  const fusedMap = new Map<string, FusedHit>();
  const touch = (chunk: DocumentChunk) => {
    const existing = fusedMap.get(chunk.id);
    if (existing) return existing;
    const created: FusedHit = { chunk, score: 0, rank: 0, lexicalRank: null, vectorRank: null };
    fusedMap.set(chunk.id, created);
    return created;
  };
  for (const hit of lexical) {
    const entry = touch(hit.chunk);
    entry.lexicalRank = hit.rank;
    entry.score += 1 / (RRF_K + hit.rank);
  }
  for (const hit of vector) {
    const entry = touch(hit.chunk);
    entry.vectorRank = hit.rank;
    entry.score += 1 / (RRF_K + hit.rank);
  }
  const fused = [...fusedMap.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((hit, index) => ({ ...hit, rank: index + 1 }));

  return {
    queryTerms,
    queryVector,
    searchable: allowed.length,
    blockedByRbac: chunks.length - allowed.length,
    lexical: lexical.slice(0, limit),
    vector: vector.slice(0, limit),
    fused,
  };
}

/**
 * Reranker local, usado quando a Cohere não está configurada. Imita o que um
 * cross-encoder faz de forma bem simplificada: olha a pergunta e o trecho
 * juntos e premia cobertura dos termos e pares de termos na mesma ordem.
 */
export function localRerankScore(query: string, text: string): number {
  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) return 0;
  const textTokens = tokenize(text);
  const textSet = new Set(textTokens);
  const prefixHit = (term: string) =>
    textSet.has(term) || (term.length >= 5 && textTokens.some((t) => t.startsWith(term.slice(0, 5))));
  const coverage = queryTerms.filter(prefixHit).length / queryTerms.length;
  const joined = ` ${textTokens.join(' ')} `;
  const pairs = queryTerms.slice(1).map((term, i) => `${queryTerms[i]} ${term}`);
  const pairHits = pairs.length ? pairs.filter((pair) => joined.includes(` ${pair} `)).length / pairs.length : 0;
  return Math.min(0.99, 0.75 * coverage ** 1.5 + 0.25 * pairHits);
}
