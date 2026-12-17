# Arquitetura / SpecDrive

**O que demonstra:** como o sistema foi pensado. A tela explica:

1. **Estilo arquitetural**: por que um monólito modular, em formato de ADR (contexto, decisão, motivos, trade-offs, alternativas avaliadas e quando evoluir para serviços separados).
2. **Visão geral dos componentes**: do navegador ao modelo e do GitHub à Azure.
3. **Stack tecnológica** por camada, com o motivo de cada escolha.
4. **Método SpecDrive**: release → épico → feature → história → critérios de aceite, o fluxo de trabalho entre mim e a IA, a definição de pronto e o link para o Kanban.
5. **Pipeline de IA e governança**: estágios do RAG ligados aos arquivos do código, matriz RAG × MCP × Fine-tuning, matriz RBAC e trilha de auditoria.

| Arquivo | Papel |
| --- | --- |
| `ArchitectureGovernanceView.tsx` | Página: junta as seções e mantém o pipeline, a matriz RBAC e a auditoria. |
| `architectureData.ts` | Conteúdo do ADR, alternativas, stack e definição de pronto. |
| `sections/ArchitectureDecisionSection.tsx` | Seção 01: decisão arquitetural. |
| `sections/SystemOverviewSection.tsx` | Seção 02: diagrama de componentes. |
| `sections/TechStackSection.tsx` | Seção 03: stack. |
| `sections/SpecDriveMethodSection.tsx` | Seção 04: método SpecDrive, com uma história real do backlog como exemplo. |

**Real vs. simulado:** o conteúdo descreve o projeto real. A matriz RBAC é a mesma usada pelo RAG e pelo MCP; a auditoria registra os eventos da sessão em memória.
