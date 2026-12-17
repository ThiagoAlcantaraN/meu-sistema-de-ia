/**
 * POST /api/agent/chat — geração fundamentada nos chunks recuperados (RAG grounding).
 * Recebe a pergunta e os trechos já autorizados por RBAC e consulta o Gemini no servidor.
 */
import { Router } from 'express';
import { geminiClient } from '../ai/geminiClient';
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

    if (!geminiClient) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY não configurada no servidor. Utilize o conector de Simulação Local ou configure a chave no ambiente.',
      });
    }

    if (chunks.length === 0) {
      return res.json({
        answer:
          `Não foram encontrados trechos autorizados para o perfil "${userProfile}" que respondam a esta solicitação no documento "${documentTitle}". ` +
          'Verifique se o perfil de acesso selecionado possui permissão sobre a seção consultada ou reformule a pergunta.',
        model: config.geminiModel,
        groundedChunkIds: [],
      });
    }

    const interaction = await geminiClient.interactions.create({
      model: config.geminiModel,
      input: buildPromptInput({ question, documentTitle, userProfile, chunks, history }),
      system_instruction: buildSystemInstruction(userProfile),
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer =
      interaction.output_text?.trim() ||
      'Não foi possível sintetizar uma resposta a partir dos trechos recuperados.';

    return res.json({
      answer,
      model: config.geminiModel,
      groundedChunkIds: chunks.map((c) => c.id),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Erro interno ao consultar o modelo Gemini.';
    console.error('Erro em /api/agent/chat:', message);
    return res.status(502).json({
      error: `Falha na comunicação com o provedor de IA: ${message}`,
    });
  }
});
