/**
 * POST /api/agent/chat — geração fundamentada nos chunks recuperados (RAG grounding).
 * Recebe a pergunta e os trechos já autorizados por RBAC e consulta o Claude no servidor.
 */
import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { claudeClient } from '../ai/claudeClient';
import {
  buildPromptInput,
  buildSystemInstruction,
  type AgentChunkPayload,
  type ChatTurn,
} from '../ai/ragPrompt';
import { config } from '../config';

interface AgentChatRequest {
  question: string;
  documentTitle: string;
  userProfile: string;
  chunks: AgentChunkPayload[];
  history?: ChatTurn[];
}

export const agentChatRouter = Router();

agentChatRouter.post('/agent/chat', async (req, res) => {
  try {
    const body = req.body as Partial<AgentChatRequest>;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const documentTitle = typeof body.documentTitle === 'string' ? body.documentTitle : 'Documento';
    const userProfile = typeof body.userProfile === 'string' ? body.userProfile : 'Público Interno';
    const chunks = Array.isArray(body.chunks) ? body.chunks : [];
    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

    if (!question) {
      return res.status(400).json({ error: 'A pergunta não pode estar vazia.' });
    }

    if (!claudeClient) {
      return res.status(503).json({
        error: 'ANTHROPIC_API_KEY não configurada no servidor. Utilize o conector de Simulação Local ou configure a chave no ambiente.',
      });
    }

    if (chunks.length === 0) {
      return res.json({
        answer:
          `Não foram encontrados trechos autorizados para o perfil "${userProfile}" que respondam a esta solicitação no documento "${documentTitle}". ` +
          'Verifique se o perfil de acesso selecionado possui permissão sobre a seção consultada ou reformule a pergunta.',
        model: config.claudeModel,
        groundedChunkIds: [],
      });
    }

    const response = await claudeClient.beta.messages.create({
      model: config.claudeModel,
      max_tokens: 16000,
      // Resposta curta e fundamentada nos trechos: esforço baixo basta e responde mais rápido.
      output_config: { effort: 'low' },
      // Se o modelo recusar por política, a API refaz a mesma chamada num modelo de fallback.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: buildSystemInstruction(userProfile),
      messages: [{ role: 'user', content: buildPromptInput({ question, documentTitle, userProfile, chunks, history }) }],
    });

    if (response.stop_reason === 'refusal') {
      return res.status(422).json({ error: 'O modelo recusou responder a esta pergunta.' });
    }

    const answer =
      response.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('')
        .trim() || 'Não foi possível sintetizar uma resposta a partir dos trechos recuperados.';

    return res.json({
      answer,
      model: response.model,
      groundedChunkIds: chunks.map((c) => c.id),
    });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: 'Limite de uso da API da Anthropic atingido. Tente de novo em instantes.' });
    }
    if (error instanceof Anthropic.AuthenticationError) {
      console.error('Erro em /api/agent/chat: ANTHROPIC_API_KEY inválida.');
      return res.status(502).json({ error: 'A chave da Anthropic configurada no servidor é inválida.' });
    }
    const message = error instanceof Error ? error.message : 'Erro interno ao consultar o Claude.';
    console.error('Erro em /api/agent/chat:', message);
    return res.status(502).json({
      error: `Falha na comunicação com o provedor de IA: ${message}`,
    });
  }
});
