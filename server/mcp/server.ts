/**
 * Servidor MCP (Model Context Protocol) escrito à mão, sem SDK, para o
 * protocolo ficar visível: mensagens JSON-RPC 2.0 que chegam por HTTP POST
 * (transporte Streamable HTTP, respondendo em JSON, sem sessão).
 *
 * Métodos atendidos:
 * - initialize                 o cliente se apresenta e combina a versão do protocolo
 * - notifications/initialized  aviso do cliente, sem resposta
 * - ping
 * - tools/list                 o catálogo: nome, descrição e JSON Schema de cada tool
 * - tools/call                 roda uma tool e devolve o resultado
 */
import { findTool, TOOLS } from './tools';

export const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const SERVER_INFO = { name: 'meu-sistema-de-ia', title: 'Meu sistema de IA · APIs públicas', version: '1.0.0' };

type Id = string | number | null;
export interface RpcRequest {
  jsonrpc: '2.0';
  id?: Id;
  method: string;
  params?: Record<string, unknown>;
}
export type RpcResponse =
  | { jsonrpc: '2.0'; id: Id; result: unknown }
  | { jsonrpc: '2.0'; id: Id; error: { code: number; message: string } };

const error = (id: Id, code: number, message: string): RpcResponse => ({ jsonrpc: '2.0', id, error: { code, message } });

/** Responde uma mensagem. Notificações (sem id) não têm resposta: devolve null. */
export async function handleRpc(message: unknown): Promise<RpcResponse | null> {
  const req = message as RpcRequest;
  if (!req || typeof req !== 'object' || req.jsonrpc !== '2.0' || typeof req.method !== 'string')
    return error(null, -32600, 'Requisição JSON-RPC inválida.');
  if (req.id === undefined) return null;
  const id = req.id;

  switch (req.method) {
    case 'initialize': {
      const asked = String(req.params?.protocolVersion ?? '');
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: 'Duas tools de leitura sobre APIs públicas brasileiras: CEP (ViaCEP) e cotação do dólar (PTAX do Banco Central).',
        },
      };
    }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS.map((t) => ({
            name: t.name,
            title: t.title,
            description: t.description,
            inputSchema: t.inputSchema,
            annotations: { readOnlyHint: true, openWorldHint: true },
          })),
        },
      };
    case 'tools/call': {
      const tool = findTool(String(req.params?.name ?? ''));
      if (!tool) return error(id, -32602, `Tool desconhecida: ${String(req.params?.name)}`);
      const args = (req.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const out = await tool.run(args);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out.data) }], structuredContent: out.data, isError: out.isError },
        };
      } catch (e) {
        // Falha da API externa: vira resultado de erro da tool, que o modelo consegue ler.
        const msg = (e as Error).name === 'TimeoutError' ? 'a API externa não respondeu a tempo' : (e as Error).message;
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Erro: ${msg}` }], isError: true } };
      }
    }
    default:
      return error(id, -32601, `Método não suportado: ${req.method}`);
  }
}
