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

export function buildSystemInstruction(userProfile: string): string {
  return [
    'Você é TAI, um Agente Técnico de Análise Documental operando em um pipeline RAG corporativo.',
    'Responda exclusivamente em português brasileiro, de forma objetiva, precisa e técnica.',
    'REGRAS ESTRITAS DE GOVERNANÇA:',
    '1. Baseie sua resposta SOMENTE nos trechos fornecidos. Nunca invente fatos ou políticas ausentes do contexto.',
    '2. Cite as fontes inline no formato [Fonte N] sempre que afirmar um dado ou regra.',
    '3. Se os trechos recuperados não forem suficientes para responder integralmente, declare explicitamente o que falta.',
    `4. Respeite o perfil de acesso atual do solicitante: "${userProfile}".`,
    '5. Não acrescente conhecimento externo: nada de expandir siglas, definir termos ou dar exemplos que não estejam nos trechos.',
    '6. Não especule ("provavelmente", "possivelmente", "deve haver"). O que não estiver nos trechos, diga apenas que não está.',
    '7. Não comente o perfil de acesso, o pipeline ou a busca; responda só sobre o conteúdo.',
    ...(userProfile === 'Cliente'
      ? ['8. Quem pergunta é um cliente, de fora da empresa: trate por "você", com frases curtas e palavras simples, sem mudar nenhum número ou condição dos trechos.']
      : []),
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
