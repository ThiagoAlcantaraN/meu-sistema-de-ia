/** Chamadas da tela de MCP ao backend (rotas em server/routes/mcp.ts). */

export interface ClaudeTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface RawCall {
  method: string;
  url: string;
  status: number;
  contentType: string;
  body: unknown;
  ms: number;
}

export type AgentStep =
  | { kind: 'tool_use'; name: string; input: unknown }
  | { kind: 'tool_result'; name: string; content: unknown; isError: boolean; ms: number }
  | { kind: 'answer'; text: string };

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Erro ${res.status}`);
  return data as T;
}

export const mcpApi = {
  async tools(): Promise<{ claudeTools: ClaudeTool[]; claudeConfigured: boolean }> {
    const res = await fetch('/api/mcp/apis');
    if (!res.ok) throw new Error(`Erro ${res.status}`);
    return res.json();
  },
  raw: (api: string, value: string) => post<RawCall>('/api/mcp/raw', { api, value }),
  agent: (tool: string, message: string) =>
    post<{ steps: AgentStep[]; model: string; usage: { input: number; output: number } }>('/api/mcp/agent', { tool, message }),
  /** Uma mensagem JSON-RPC para o servidor MCP, do mesmo jeito que um agente mandaria. */
  async rpc(message: Record<string, unknown>): Promise<{ status: number; ms: number; body: unknown }> {
    const started = performance.now();
    const res = await fetch('/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify(message),
    });
    const body = res.status === 202 ? null : await res.json();
    return { status: res.status, ms: Math.round(performance.now() - started), body };
  },
};
