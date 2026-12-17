# Gestão de tarefas

**O que demonstra:** como as especificações (SpecDrive) viram entregas rastreáveis. Cada tarefa tem pilar (Arquitetura, RAG, MCP, Fine-tuning), perfil RBAC responsável, prioridade e status.

| Arquivo | Papel |
| --- | --- |
| `TaskManagementView.tsx` | Quadro de tarefas com criação, filtros e mudança de status. |
| `initialTasks.ts` | Backlog inicial de exemplo. |

**Real vs. simulado:** estado em memória, sem banco de dados. Ao recarregar a página, volta ao backlog inicial.
