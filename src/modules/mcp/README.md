# MCP — Model Context Protocol

**O que demonstra:** como uma API vira uma ferramenta que um agente de IA usa, em três camadas, com duas APIs públicas reais:
o ViaCEP (consulta de CEP) e a PTAX do Banco Central (cotação do dólar).

1. **A API pura:** a URL e a resposta crua, com o que atrapalharia um agente.
2. **A tradução em tool:** a definição que vai para o Claude (nome, descrição e JSON Schema) e o adaptador que chama a API
   e limpa a resposta. A tela roda uma conversa real com o Claude e mostra o `tool_use` e o `tool_result`.
3. **O servidor MCP:** as mesmas tools publicadas em `/mcp` (JSON-RPC 2.0 por HTTP), para qualquer agente conectar.

| Arquivo | Papel |
| --- | --- |
| `McpModuleView.tsx` | A tela: lista de APIs e as três etapas, tudo chamado ao vivo. |
| `mcpCatalog.ts` | Texto de cada API: o que atrapalha na resposta crua, o adaptador resumido e os exemplos. |
| `mcpApi.ts` | Chamadas ao backend e ao servidor MCP. |
| `server/mcp/apis.ts` | As chamadas cruas às APIs. |
| `server/mcp/tools.ts` | As tools: definição e adaptador, usadas pelo agente do app e pelo servidor MCP. |
| `server/mcp/server.ts` | O servidor MCP escrito à mão, sem SDK: `initialize`, `ping`, `tools/list` e `tools/call`. |
| `server/routes/mcp.ts` | `POST /mcp` e as rotas da tela (`/api/mcp/*`). |

**Real vs. simulado:** **real.** As APIs, o Claude e o servidor MCP respondem de verdade.

**Conectar outro agente:** `claude mcp add --transport http meu-sistema-de-ia https://meu-sistema-de-ia.azurewebsites.net/mcp`
