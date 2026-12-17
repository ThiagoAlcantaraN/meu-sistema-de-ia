/**
 * Montagem do prompt de geração fundamentada (RAG grounding).
 * O modelo recebe apenas os chunks já filtrados por RBAC no front-end e é
 * instruído a citar as fontes no formato [Chunk #XX].
 */

export interface AgentChunkPayload {
  id: string;
  index: number;
  heading: string;
  content: string;
  accessProfile: string;
  score: number;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export function buildSystemInstruction(userProfile: string): string {
  return [
    'Você é TAI, um Agente Técnico de Análise Documental operando em um pipeline RAG corporativo.',
    'Responda exclusivamente em português brasileiro, de forma objetiva, precisa e técnica.',
    'REGRAS ESTRITAS DE GOVERNANÇA:',
    '1. Baseie sua resposta SOMENTE nos trechos (chunks) fornecidos abaixo. Nunca invente fatos ou políticas ausentes do contexto.',
    '2. Cite os chunks utilizados inline de forma discreta no formato [Chunk #XX] sempre que afirmar um dado ou regra.',
    '3. Se os trechos recuperados não forem suficientes para responder integralmente, declare explicitamente o que falta.',
    `4. Respeite o perfil de acesso atual do solicitante: "${userProfile}".`,
  ].join('\n');
}

export function buildPromptInput(params: {
  question: string;
  documentTitle: string;
  userProfile: string;
  chunks: AgentChunkPayload[];
  history: ChatTurn[];
}): string {
  const contextBlock = params.chunks
    .map(
      (chunk) =>
        `[Chunk #${String(chunk.index + 1).padStart(2, '0')} | Seção: ${chunk.heading} | Perfil: ${chunk.accessProfile} | Relevância: ${Math.round(chunk.score * 100)}%]\n${chunk.content}`
    )
    .join('\n\n---\n\n');

  const conversationHistory =
    params.history.length > 0
      ? params.history
          .map((turn) => `${turn.role === 'user' ? 'Usuário' : 'Agente'}: ${turn.text}`)
          .join('\n')
      : 'Sem histórico anterior.';

  return [
    `Documento ativo: ${params.documentTitle}`,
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
