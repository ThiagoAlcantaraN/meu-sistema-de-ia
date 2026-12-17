import { RBAC_PERMISSIONS } from '../data/sampleDocuments';
import type { AccessProfile, DocumentChunk, RetrievedSource } from '../types/rag';

const STOP_WORDS_PT = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das',
  'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'com', 'sem', 'sob', 'sobre',
  'e', 'ou', 'que', 'qual', 'quais', 'como', 'onde', 'quando', 'quem', 'se',
  'ao', 'aos', 'à', 'às', 'pelo', 'pela', 'pelos', 'pelas', 'este', 'esta',
  'esse', 'essa', 'isso', 'aquilo', 'é', 'são', 'foi', 'ser', 'estar', 'tem',
  'têm', 'ter', 'há', 'mais', 'menos', 'muito', 'já', 'não', 'sim', 'entre',
]);

/**
 * Normaliza texto para comparação lexical robusta (remove acentos e pontuação).
 */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS_PT.has(token));
}

/**
 * Verifica se um perfil RBAC de usuário possui autorização para acessar um chunk.
 */
export function isChunkAuthorized(
  userProfile: AccessProfile,
  chunkProfile: AccessProfile
): boolean {
  const allowed = RBAC_PERMISSIONS[userProfile] ?? ['Público Interno'];
  return allowed.includes(chunkProfile);
}

export interface RetrievalResult {
  authorizedSources: RetrievedSource[];
  blockedByRbacCount: number;
}

/**
 * Executa a recuperação híbrida simulada (BM25 simplificado + boost de título de seção),
 * aplicando o filtro RBAC ANTES da entrega dos trechos ao agente.
 * Retorna também quantos chunks relevantes foram retidos pela política de segurança.
 */
export function retrieveRelevantChunks(
  query: string,
  chunks: DocumentChunk[],
  userProfile: AccessProfile,
  topK = 4
): RetrievalResult {
  const queryTerms = Array.from(new Set(tokenize(query)));

  if (queryTerms.length === 0) {
    const fallbackAuthorized = chunks
      .filter((c) => isChunkAuthorized(userProfile, c.metadata.accessProfile))
      .slice(0, topK)
      .map((chunk) => ({ chunk, score: 0.45, matchedTerms: [] }));
    return { authorizedSources: fallbackAuthorized, blockedByRbacCount: 0 };
  }

  const scoredAll = chunks.map((chunk) => {
    const bodyTokens = tokenize(chunk.content);
    const headingTokens = new Set(tokenize(chunk.metadata.sectionHeading));
    const bodyTokenSet = new Set(bodyTokens);

    const matchedTerms: string[] = [];
    let rawPoints = 0;

    for (const term of queryTerms) {
      let termHit = false;
      // Correspondência exata ou por prefixo técnico (ex: "criptograf" -> "criptografia")
      for (const candidate of bodyTokenSet) {
        if (candidate === term || (term.length >= 4 && candidate.startsWith(term.slice(0, 4)))) {
          rawPoints += candidate === term ? 2.0 : 1.1;
          termHit = true;
          break;
        }
      }
      if (headingTokens.has(term)) {
        rawPoints += 1.6;
        termHit = true;
      }
      if (termHit) {
        matchedTerms.push(term);
      }
    }

    // Normaliza o score entre 0 e 0.99 baseado na cobertura da pergunta
    const maxPossible = queryTerms.length * 3.2;
    const normalizedScore = Math.min(0.99, rawPoints / Math.max(1, maxPossible));

    return {
      chunk,
      score: normalizedScore,
      matchedTerms,
    };
  });

  // Ordena por relevância decrescente
  const relevantMatches = scoredAll
    .filter((item) => item.score >= 0.12)
    .sort((a, b) => b.score - a.score);

  let blockedByRbacCount = 0;
  const authorizedSources: RetrievedSource[] = [];

  for (const match of relevantMatches) {
    if (!isChunkAuthorized(userProfile, match.chunk.metadata.accessProfile)) {
      blockedByRbacCount += 1;
      continue;
    }
    if (authorizedSources.length < topK) {
      authorizedSources.push(match);
    }
  }

  // Caso não haja nenhum match lexical forte, mas existam chunks autorizados,
  // retorna os primeiros chunks autorizados com score baixo apenas se não houve bloqueio total
  if (authorizedSources.length === 0 && blockedByRbacCount === 0) {
    const fallback = chunks
      .filter((c) => isChunkAuthorized(userProfile, c.metadata.accessProfile))
      .slice(0, Math.min(2, topK))
      .map((chunk) => ({ chunk, score: 0.25, matchedTerms: [] }));
    return { authorizedSources: fallback, blockedByRbacCount: 0 };
  }

  return {
    authorizedSources,
    blockedByRbacCount,
  };
}
