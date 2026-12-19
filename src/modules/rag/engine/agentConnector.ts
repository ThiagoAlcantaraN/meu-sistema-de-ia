import type { AccessProfile, ConnectorMode, DocumentSourceType, RetrievedSource } from '../../../shared/types/domain';

export interface AgentQueryInput {
  question: string;
  documentTitle: string;
  userProfile: AccessProfile;
  sources: RetrievedSource[];
  blockedByRbacCount: number;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  connectorMode: ConnectorMode;
  /** true quando o servidor tem banco + Cohere: a busca acontece no servidor (/api/rag/ask). */
  useDatabase?: boolean;
}

export interface AgentQueryResponse {
  answer: string;
  /** A pergunta gravada em rag.ask_runs, para o voto. Só existe quando a resposta veio do banco. */
  runId?: string;
  modelLabel: string;
  connectorUsed: ConnectorMode;
  /** Trechos que a busca no banco devolveu (substituem os do motor local). */
  sources?: RetrievedSource[];
  blockedByRbacCount?: number;
}

export interface ServerHealthStatus {
  ok: boolean;
  claudeConfigured: boolean;
  cohereConfigured?: boolean;
  databaseConfigured?: boolean;
  model: string;
}

/**
 * Verifica a disponibilidade do conector real (/api/agent/chat) no servidor Express.
 */
export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { ok: false, claudeConfigured: false, model: 'claude-opus-5-5' };
    }
    return (await res.json()) as ServerHealthStatus;
  } catch {
    return { ok: false, claudeConfigured: false, model: 'claude-opus-5-5' };
  }
}

/**
 * Ponto único de orquestração do Agente de IA.
 * Com o banco configurado, a busca e a resposta acontecem no servidor
 * (/api/rag/ask); só com o Claude, os trechos do motor local vão para
 * /api/agent/chat; sem chave, o conector local responde de forma extrativa.
 */
export async function queryAgentConnector(
  params: AgentQueryInput
): Promise<AgentQueryResponse> {
  if (params.connectorMode === 'claude-api') {
    return params.useDatabase ? executeDatabaseRagConnector(params) : executeClaudeApiConnector(params);
  }
  return executeLocalGroundedConnector(params);
}

interface AskSource {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  fileName: string;
  chunkIndex: number;
  sectionHeading: string;
  accessProfile: AccessProfile;
  content: string;
  score: number;
}

const sourceTypeOf = (fileName: string): DocumentSourceType => {
  const ext = fileName.split('.').pop()?.toLowerCase();
  return ext === 'md' || ext === 'csv' || ext === 'json' ? ext : 'txt';
};

/** Rótulo da resposta: modelo e o que os guardrails decidiram. */
function guardrailLabel(
  model: string | null,
  guardrails?: { verdict: string; claims: { supported: boolean }[] },
  fromCache = false
): string {
  const base = !model ? 'Busca no banco' : fromCache ? `Cache semântico · resposta do ${model}` : `${model} · pgvector + Cohere`;
  if (!guardrails) return base;
  switch (guardrails.verdict) {
    case 'passed': {
      const supported = guardrails.claims.filter((c) => c.supported).length;
      return guardrails.claims.length ? `${base} · guardrails ok (${supported}/${guardrails.claims.length} afirmações apoiadas)` : `${base} · guardrails ok`;
    }
    case 'blocked-input':
      return 'Bloqueada pelo guardrail de entrada';
    case 'blocked-output':
      return `${base} · bloqueada pelo guardrail de saída`;
    case 'no-context':
      return `${base} · sem trecho relevante`;
    default:
      return base;
  }
}

/**
 * Pipeline real: o servidor embeda a pergunta, faz a busca híbrida no Postgres
 * (com o filtro de acesso no SQL), reordena com a Cohere e responde com o Claude.
 */
async function executeDatabaseRagConnector(params: AgentQueryInput): Promise<AgentQueryResponse> {
  const response = await fetch('/api/rag/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: params.question, accessProfile: params.userProfile, history: params.history }),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    answer?: string;
    model?: string | null;
    error?: string;
    sources?: AskSource[];
    blockedByAccess?: number;
    guardrails?: { verdict: string; claims: { supported: boolean }[] };
    route?: { runId: string | null; cache: { status: string } | null };
  };
  if (!response.ok) throw new Error(payload.error || `Erro HTTP ${response.status} ao consultar /api/rag/ask.`);

  const sources: RetrievedSource[] = (payload.sources ?? []).map((s) => ({
    score: s.score,
    matchedTerms: [],
    chunk: {
      id: s.chunkId,
      index: s.chunkIndex,
      content: s.content,
      overlapPrefix: '',
      sizeChars: s.content.length,
      metadata: {
        documentId: s.documentId,
        documentTitle: s.documentTitle,
        sectionHeading: s.sectionHeading,
        accessProfile: s.accessProfile,
        charStart: 0,
        charEnd: s.content.length,
        estimatedTokens: Math.ceil(s.content.length / 4),
        overlapChars: 0,
        sourceFormat: sourceTypeOf(s.fileName),
        ingestedAt: '',
      },
    },
  }));

  return {
    answer: payload.answer || 'Resposta vazia retornada pelo modelo.',
    runId: payload.route?.runId ?? undefined,
    modelLabel: guardrailLabel(payload.model ?? null, payload.guardrails, payload.route?.cache?.status === 'hit'),
    connectorUsed: 'claude-api',
    sources,
    blockedByRbacCount: payload.blockedByAccess ?? 0,
  };
}

/**
 * Claude com os trechos do motor local (servidor sem banco).
 */
async function executeClaudeApiConnector(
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
    modelLabel: payload.model || 'claude-opus-5-5',
    connectorUsed: 'claude-api',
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
    const chunkTag = `[Fonte ${primarySources.indexOf(src) + 1}]`;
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
