/**
 * Rotas do módulo MCP.
 *
 * POST /mcp                 o servidor MCP (JSON-RPC 2.0, Streamable HTTP, sem sessão)
 * GET  /api/mcp/apis        as tools no formato que vai para o Claude (a "tradução")
 * POST /api/mcp/raw         chama a API pura e devolve status e corpo crus
 * POST /api/mcp/agent       uma conversa curta com o Claude usando uma tool, passo a passo
 */
import Anthropic from '@anthropic-ai/sdk';
import { Router, type Request, type Response } from 'express';
import { claudeClient } from '../ai/claudeClient';
import { config } from '../config';
import { rateLimit } from '../http/rateLimit';
import { callPtax, callViaCep, ptaxDayUrl, ptaxLatestUrl } from '../mcp/apis';
import { handleRpc } from '../mcp/server';
import { findTool, TOOLS } from '../mcp/tools';

// ---------------------------------------------------------------------------
// O servidor MCP
// ---------------------------------------------------------------------------

export const mcpRouter = Router();
const mcpLimit = rateLimit({ windowMs: 60 * 60_000, max: 300 });

mcpRouter.post('/mcp', mcpLimit, async (req: Request, res: Response) => {
  // Proteção contra DNS rebinding pedida pela especificação: navegador só do próprio site.
  const origin = req.get('origin');
  if (origin && new URL(origin).host !== req.get('host')) {
    return res.status(403).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Origem não permitida.' } });
  }
  if (Array.isArray(req.body)) {
    return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Lotes não são suportados.' } });
  }
  const response = await handleRpc(req.body);
  // Notificação: aceita, sem corpo.
  if (!response) return res.status(202).end();
  res.json(response);
});

// Sem fluxo SSE aberto pelo servidor nem sessões para encerrar.
mcpRouter.get('/mcp', (_req, res) => res.status(405).set('Allow', 'POST').json({ error: 'Use POST com JSON-RPC.' }));
mcpRouter.delete('/mcp', (_req, res) => res.status(405).set('Allow', 'POST').end());

// ---------------------------------------------------------------------------
// Rotas da tela
// ---------------------------------------------------------------------------

export const mcpApiRouter = Router();
const rawLimit = rateLimit({ windowMs: 60 * 60_000, max: 120 });
const agentLimit = rateLimit({ windowMs: 60 * 60_000, max: 20 });

/** As tools no formato da Messages API da Anthropic: é isso que vai no campo tools. */
const claudeTools = () =>
  TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));

mcpApiRouter.get('/mcp/apis', (_req, res) => {
  res.json({ claudeTools: claudeTools(), claudeConfigured: !!claudeClient });
});

mcpApiRouter.post('/mcp/raw', rawLimit, async (req: Request, res: Response) => {
  const api = req.body?.api;
  const value = typeof req.body?.value === 'string' ? req.body.value.trim().slice(0, 20) : '';
  try {
    if (api === 'cep') return res.json(await callViaCep(value || '01310100'));
    if (api === 'dolar') {
      // Aqui vai do jeito que a API pede (MM-DD-AAAA); vazio pede o período dos últimos dias.
      const url = /^\d{2}-\d{2}-\d{4}$/.test(value) ? ptaxDayUrl(value) : ptaxLatestUrl();
      return res.json(await callPtax(url));
    }
    res.status(400).json({ error: 'API desconhecida.' });
  } catch (e) {
    const timeout = (e as Error).name === 'TimeoutError';
    res.status(502).json({ error: timeout ? 'A API externa não respondeu a tempo.' : (e as Error).message });
  }
});

type Step =
  | { kind: 'tool_use'; name: string; input: unknown }
  | { kind: 'tool_result'; name: string; content: unknown; isError: boolean; ms: number }
  | { kind: 'answer'; text: string };

const SYSTEM =
  'Você é um assistente que responde em português do Brasil, em no máximo três frases. ' +
  'Use as ferramentas para buscar endereços e cotações; nunca invente esses dados.';

mcpApiRouter.post('/mcp/agent', agentLimit, async (req: Request, res: Response) => {
  if (!claudeClient) return res.status(503).json({ error: 'ANTHROPIC_API_KEY não configurada no servidor.' });
  const tool = findTool(String(req.body?.tool ?? ''));
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 300) : '';
  if (!tool || !message) return res.status(400).json({ error: 'Informe a tool e a mensagem.' });

  const tools = [{ name: tool.name, description: tool.description, input_schema: tool.inputSchema }];
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: message }];
  const steps: Step[] = [];
  let model: string = config.claudeModel;
  const usage = { input: 0, output: 0 };

  try {
    // O laço da tradução: o modelo pede a tool, o app chama a API e devolve o resultado.
    for (let round = 0; round < 4; round++) {
      const response = await claudeClient.beta.messages.create({
        model: config.claudeModel,
        max_tokens: 4000,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        tools: tools as Anthropic.Beta.BetaToolUnion[],
        messages,
      });
      model = response.model;
      usage.input += response.usage.input_tokens;
      usage.output += response.usage.output_tokens;
      if (response.stop_reason === 'refusal') return res.status(422).json({ error: 'O modelo recusou a mensagem.' });

      const uses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      const text = response.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim();

      if (response.stop_reason !== 'tool_use' || uses.length === 0) {
        steps.push({ kind: 'answer', text: text || '(sem texto)' });
        break;
      }

      // O conteúdo do assistente volta inteiro, sem alterar, como a API exige.
      messages.push({ role: 'assistant', content: response.content as Anthropic.Beta.BetaContentBlockParam[] });
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const use of uses) {
        steps.push({ kind: 'tool_use', name: use.name, input: use.input });
        const started = performance.now();
        let out;
        try {
          out = await findTool(use.name)!.run(use.input as Record<string, unknown>);
        } catch (e) {
          out = { data: { erro: (e as Error).name === 'TimeoutError' ? 'a API externa não respondeu a tempo' : (e as Error).message }, isError: true };
        }
        steps.push({ kind: 'tool_result', name: use.name, content: out.data, isError: out.isError, ms: Math.round(performance.now() - started) });
        results.push({ type: 'tool_result', tool_use_id: use.id, content: JSON.stringify(out.data), is_error: out.isError });
      }
      messages.push({ role: 'user', content: results });
    }
    res.json({ steps, model, usage });
  } catch (error) {
    const status = error instanceof Anthropic.RateLimitError ? 429 : 502;
    res.status(status).json({ error: `Falha ao falar com o Claude: ${(error as Error).message}` });
  }
});
