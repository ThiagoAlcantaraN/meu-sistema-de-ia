/**
 * POST /api/agent/chat — geração fundamentada nos chunks enviados pela tela.
 * Usada quando o servidor tem o Claude mas não tem o banco: os trechos vêm do
 * motor local do navegador. Com o banco configurado, o chat usa /api/rag/ask,
 * em que a própria busca acontece no servidor.
 */
import { Router } from 'express';
import { AnswerError, generateGroundedAnswer } from '../ai/answer';
import type { AgentChunkPayload, ChatTurn } from '../ai/ragPrompt';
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
  const body = req.body as Partial<AgentChatRequest>;
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const documentTitle = typeof body.documentTitle === 'string' ? body.documentTitle : 'Documento';
  const userProfile = typeof body.userProfile === 'string' ? body.userProfile : 'Público Interno';
  const chunks = Array.isArray(body.chunks) ? body.chunks.slice(0, 8) : [];
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

  if (!question) return res.status(400).json({ error: 'A pergunta não pode estar vazia.' });

  if (chunks.length === 0) {
    return res.json({
      answer:
        `Não foram encontrados trechos autorizados para o perfil "${userProfile}" que respondam a esta solicitação no documento "${documentTitle}". ` +
        'Verifique se o perfil de acesso selecionado possui permissão sobre a seção consultada ou reformule a pergunta.',
      model: config.claudeModel,
      groundedChunkIds: [],
    });
  }

  try {
    const { answer, model } = await generateGroundedAnswer({ question, documentTitle, userProfile, chunks, history });
    return res.json({ answer, model, groundedChunkIds: chunks.map((c) => c.id) });
  } catch (error) {
    const status = error instanceof AnswerError ? error.status : 502;
    const message = error instanceof Error ? error.message : 'Erro interno ao consultar o Claude.';
    console.error('Erro em /api/agent/chat:', message);
    return res.status(status).json({ error: message });
  }
});
