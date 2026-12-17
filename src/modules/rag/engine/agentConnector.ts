import type { AccessProfile, ConnectorMode, RetrievedSource } from '../../../shared/types/domain';

export interface AgentQueryInput {
  question: string;
  documentTitle: string;
  userProfile: AccessProfile;
  sources: RetrievedSource[];
  blockedByRbacCount: number;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  connectorMode: ConnectorMode;
}

export interface AgentQueryResponse {
  answer: string;
  modelLabel: string;
  connectorUsed: ConnectorMode;
}

export interface ServerHealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  model: string;
}

/**
 * Verifica a disponibilidade do conector real (/api/agent/chat) no servidor Express.
 */
export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { ok: false, geminiConfigured: false, model: 'gemini-4-hydrogen' };
    }
    return (await res.json()) as ServerHealthStatus;
  } catch {
    return { ok: false, geminiConfigured: false, model: 'gemini-4-hydrogen' };
  }
}

/**
 * Ponto único de orquestração do Agente de IA.
 * Despacha para o endpoint real do servidor (/api/agent/chat via @google/genai)
 * ou para o conector local determinístico em apresentações offline.
 */
export async function queryAgentConnector(
  params: AgentQueryInput
): Promise<AgentQueryResponse> {
  if (params.connectorMode === 'gemini-api') {
    return executeGeminiApiConnector(params);
  }
  return executeLocalGroundedConnector(params);
}

/**
 * Conector de Produção (API Real via Express -> @google/genai Interactions API).
 */
async function executeGeminiApiConnector(
  params: AgentQueryInput
): Promise<AgentQueryResponse> {
  const response = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: params.question,
      documentTitle: params.documentTitle,
      userProfile: params.userProfile,
      history: params.history,
      chunks: params.sources.map((s) => ({
        id: s.chunk.id,
        index: s.chunk.index,
        heading: s.chunk.metadata.sectionHeading,
        content: s.chunk.content,
        accessProfile: s.chunk.metadata.accessProfile,
        score: s.score,
      })),
    }),
  });

  const payload = (await response.json()) as {
    answer?: string;
    model?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error || `Erro HTTP ${response.status} ao consultar /api/agent/chat.`
    );
  }

  return {
    answer: payload.answer || 'Resposta vazia retornada pelo modelo.',
    modelLabel: payload.model || 'gemini-4-hydrogen',
    connectorUsed: 'gemini-api',
  };
}

/**
 * Conector Local Determinístico para demonstrações sem dependência de rede/chave.
 * Sintetiza a resposta exclusivamente a partir das sentenças dos chunks autorizados.
 */
async function executeLocalGroundedConnector(
  params: AgentQueryInput
): Promise<AgentQueryResponse> {
  // Simula latência realista curta de pipeline local
  await new Promise((resolve) => setTimeout(resolve, 260));

  if (params.sources.length === 0) {
    const rbacNote =
      params.blockedByRbacCount > 0
        ? ` Foram identificados ${params.blockedByRbacCount} trecho(s) potencialmente relevantes, porém retidos pela política RBAC para o perfil "${params.userProfile}".`
        : '';

    return {
      answer:
        `Não há evidências autorizadas no documento "${params.documentTitle}" para responder a esta pergunta com o perfil "${params.userProfile}".${rbacNote}`,
      modelLabel: 'Simulador RAG Extrativo',
      connectorUsed: 'local-rag',
    };
  }

  const primarySources = params.sources.slice(0, 3);
  const synthesizedLines: string[] = [];

  for (const src of primarySources) {
    const chunkTag = `[Chunk #${String(src.chunk.index + 1).padStart(2, '0')}]`;
    // Remove prefixo de cabeçalho markdown redundante ao sintetizar
    const cleanSentences = src.chunk.content
      .replace(/^#{1,3}\s+.*$/gm, '')
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 24);

    const bestExcerpt = cleanSentences.slice(0, 2).join(' ');
    if (bestExcerpt) {
      synthesizedLines.push(
        `• **${src.chunk.metadata.sectionHeading}** ${chunkTag}: ${bestExcerpt}`
      );
    }
  }

  const rbacFooter =
    params.blockedByRbacCount > 0
      ? `\n\nNota de governança: ${params.blockedByRbacCount} chunk(s) com termos compatíveis foram omitidos automaticamente pelo filtro RBAC (${params.userProfile}).`
      : '';

  return {
    answer:
      `Com base nos trechos autorizados de "${params.documentTitle}" para o perfil **${params.userProfile}**:\n\n` +
      synthesizedLines.join('\n\n') +
      rbacFooter,
    modelLabel: 'Simulador RAG Extrativo',
    connectorUsed: 'local-rag',
  };
}
