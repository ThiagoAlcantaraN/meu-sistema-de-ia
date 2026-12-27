/**
 * Montagem do prompt de geração fundamentada (RAG grounding).
 * O modelo recebe apenas os trechos já autorizados para o perfil e é instruído
 * a citar as fontes no formato [Fonte N], na ordem em que foram entregues.
 */

export interface AgentChunkPayload {
  id: string;
  index: number;
  heading: string;
  content: string;
  accessProfile: string;
  score: number;
  /** Documento de origem (quando a busca cobre vários documentos). */
  documentTitle?: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export function buildPromptInput(params: {
  question: string;
  documentTitle: string;
  userProfile: string;
  chunks: AgentChunkPayload[];
  history: ChatTurn[];
}): string {
  const contextBlock = params.chunks
    .map((chunk, i) => {
      const origin = chunk.documentTitle ? ` | Documento: ${chunk.documentTitle}` : '';
      return `[Fonte ${i + 1}${origin} | Seção: ${chunk.heading} | Perfil: ${chunk.accessProfile} | Relevância: ${Math.round(chunk.score * 100)}%]\n${chunk.content}`;
    })
    .join('\n\n---\n\n');

  const conversationHistory =
    params.history.length > 0
      ? params.history.map((turn) => `${turn.role === 'user' ? 'Usuário' : 'Agente'}: ${turn.text}`).join('\n')
      : 'Sem histórico anterior.';

  return [
    `Base consultada: ${params.documentTitle}`,
    `Perfil RBAC do solicitante: ${params.userProfile}`,
    '',
    'Histórico recente da conversa:',
    conversationHistory,
    '',
    'Contexto recuperado pelo pipeline RAG (já filtrado por RBAC):',
    contextBlock,
    '',
    `Pergunta atual: ${params.question}`,
  ].join('\n');
}
