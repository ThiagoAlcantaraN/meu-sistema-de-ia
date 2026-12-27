/**
 * Geração da resposta com o Claude a partir dos trechos recuperados.
 * Usada pelo chat com a busca no banco (/api/rag/ask) e pelo chat com os
 * trechos enviados pela tela (/api/agent/chat).
 */
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config';
import { traceChat } from '../observability/tracing';
import { recordClaudeUsage, recordSourcesText } from '../rag/usage';
import { claudeClient } from './claudeClient';
import { buildSystemInstruction } from '../../src/shared/guardrails/definitions';
import { buildPromptInput, type AgentChunkPayload, type ChatTurn } from './ragPrompt';

export class AnswerError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export async function generateGroundedAnswer(params: {
  /** Modelo da resposta; sem ele, o modelo padrão do servidor. */
  model?: string;
  question: string;
  documentTitle: string;
  userProfile: string;
  chunks: AgentChunkPayload[];
  history: ChatTurn[];
  /** Recebe cada pedaço do texto assim que o modelo escreve. */
  onText?: (text: string) => void;
}): Promise<{ answer: string; model: string }> {
  if (!claudeClient) throw new AnswerError('ANTHROPIC_API_KEY não configurada no servidor.', 503);

  const model = params.model ?? config.claudeModel;
  try {
    const response = await traceChat('answer', model, () => {
      const stream = claudeClient!.beta.messages.stream({
        model,
        max_tokens: 16000,
        // Resposta curta e fundamentada nos trechos: esforço baixo basta e responde mais rápido.
        output_config: { effort: 'low' },
        // Se o modelo recusar por política, a API continua num modelo de fallback, na mesma transmissão.
        // O Haiku não tem fallback no servidor: a recusa volta como stop_reason 'refusal'.
        ...(model.startsWith('claude-haiku')
          ? {}
          : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
        system: buildSystemInstruction(params.userProfile),
        messages: [{ role: 'user', content: buildPromptInput(params) }],
      });
      if (params.onText) stream.on('text', params.onText);
      return stream.finalMessage();
    });

    recordClaudeUsage('answer', response.model, response.usage);
    recordSourcesText(params.chunks.map((c) => c.content).join('\n'));
    if (response.stop_reason === 'refusal') throw new AnswerError('O modelo recusou responder a esta pergunta.', 422);

    const answer =
      response.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('')
        .trim() || 'Não foi possível sintetizar uma resposta a partir dos trechos recuperados.';
    return { answer, model: response.model };
  } catch (error) {
    if (error instanceof AnswerError) throw error;
    if (error instanceof Anthropic.RateLimitError)
      throw new AnswerError('Limite de uso da API da Anthropic atingido. Tente de novo em instantes.', 429);
    if (error instanceof Anthropic.AuthenticationError)
      throw new AnswerError('A chave da Anthropic configurada no servidor é inválida.', 502);
    throw new AnswerError(`Falha na comunicação com o Claude: ${error instanceof Error ? error.message : 'erro'}`, 502);
  }
}
