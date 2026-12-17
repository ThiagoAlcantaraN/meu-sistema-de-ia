/**
 * Servidor Express (porta 3000) responsável por:
 * 1. Servir os endpoints REST do Agente de IA (/api/health e /api/agent/chat)
 *    utilizando a SDK oficial @google/genai (Interactions API) no servidor.
 * 2. Montar o middleware do Vite em desenvolvimento ou servir dist/ em produção.
 */
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Inicializa o cliente Gemini no servidor quando a chave estiver disponível no ambiente.
const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface AgentChunkPayload {
  id: string;
  index: number;
  heading: string;
  content: string;
  accessProfile: string;
  score: number;
}

interface AgentChatRequest {
  question: string;
  documentTitle: string;
  userProfile: string;
  chunks: AgentChunkPayload[];
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Endpoint de diagnóstico simples sem expor segredos
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(ai),
      model: 'gemini-4-hydrogen',
    });
  });

  // Endpoint de geração fundamentada em chunks recuperados (RAG Grounding)
  app.post('/api/agent/chat', async (req, res) => {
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

      if (!ai) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY não configurada no servidor. Utilize o conector de Simulação Local ou configure a chave no ambiente.',
        });
      }

      if (chunks.length === 0) {
        return res.json({
          answer:
            `Não foram encontrados trechos autorizados para o perfil "${userProfile}" que respondam a esta solicitação no documento "${documentTitle}". ` +
            'Verifique se o perfil de acesso selecionado possui permissão sobre a seção consultada ou reformule a pergunta.',
          model: 'gemini-4-hydrogen',
          groundedChunkIds: [],
        });
      }

      const contextBlock = chunks
        .map(
          (chunk) =>
            `[Chunk #${String(chunk.index + 1).padStart(2, '0')} | Seção: ${chunk.heading} | Perfil: ${chunk.accessProfile} | Relevância: ${Math.round(chunk.score * 100)}%]\n${chunk.content}`
        )
        .join('\n\n---\n\n');

      const conversationHistory =
        history.length > 0
          ? history
              .map((turn) => `${turn.role === 'user' ? 'Usuário' : 'Agente'}: ${turn.text}`)
              .join('\n')
          : 'Sem histórico anterior.';

      const systemInstruction = [
        'Você é TAI, um Agente Técnico de Análise Documental operando em um pipeline RAG corporativo.',
        'Responda exclusivamente em português brasileiro, de forma objetiva, precisa e técnica.',
        'REGRAS ESTRITAS DE GOVERNANÇA:',
        '1. Baseie sua resposta SOMENTE nos trechos (chunks) fornecidos abaixo. Nunca invente fatos ou políticas ausentes do contexto.',
        '2. Cite os chunks utilizados inline de forma discreta no formato [Chunk #XX] sempre que afirmar um dado ou regra.',
        '3. Se os trechos recuperados não forem suficientes para responder integralmente, declare explicitamente o que falta.',
        `4. Respeite o perfil de acesso atual do solicitante: "${userProfile}".`,
      ].join('\n');

      const promptInput = [
        `Documento ativo: ${documentTitle}`,
        `Perfil RBAC do solicitante: ${userProfile}`,
        '',
        'Histórico recente da conversa:',
        conversationHistory,
        '',
        'Contexto recuperado pelo pipeline RAG (já filtrado por RBAC):',
        contextBlock,
        '',
        `Pergunta atual: ${question}`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const answer =
        interaction.output_text?.trim() ||
        'Não foi possível sintetizar uma resposta a partir dos trechos recuperados.';

      return res.json({
        answer,
        model: 'gemini-4-hydrogen',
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

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Aplicação não compilada. Execute npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor DocuRAG Studio ativo na porta ${PORT}`);
  });
}

startServer();
