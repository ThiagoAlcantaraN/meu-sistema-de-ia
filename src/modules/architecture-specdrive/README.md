# Arquitetura / SpecDrive

**O que demonstra:** a visão de arquitetura da solução, com o fluxo ponta a ponta em estágios (ingestão → chunking → recuperação com RBAC → geração → governança). Cada estágio indica entradas, saídas, controle de segurança e **o arquivo do código que o implementa**. Inclui ainda a matriz decisória RAG × MCP × Fine-tuning, a matriz RBAC e a trilha de auditoria da sessão.

| Arquivo | Papel |
| --- | --- |
| `ArchitectureGovernanceView.tsx` | Fluxo interativo, matriz RBAC (a partir de [`shared/rbac/accessControl.ts`](../../shared/rbac/accessControl.ts)) e auditoria. |

**Real vs. simulado:** a matriz RBAC é a mesma usada pelo RAG e pelo MCP. A auditoria registra os eventos da sessão em memória.
