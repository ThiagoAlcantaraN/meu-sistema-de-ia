# MCP — Model Context Protocol

**O que demonstra:** como expor ferramentas corporativas a um agente de IA de forma controlada. Cada ferramenta tem contrato de entrada em JSON Schema, modo (`read-only` ou `controlled-write`), perfil RBAC mínimo, timeout e rate limit.

| Arquivo | Papel |
| --- | --- |
| `McpModuleView.tsx` | Catálogo de ferramentas, inspeção do contrato e simulação de chamada com checagem de permissão. |
| `mcpTools.ts` | Catálogo das ferramentas (servidores `mcp-pix-core`, `mcp-billing-audit`, `mcp-security-ops`) com exemplos de entrada e saída. |

**Real vs. simulado:** **simulado.** As chamadas devolvem respostas de exemplo, sem conexão com sistemas externos. A checagem de permissão é real e usa a mesma regra RBAC do RAG.
