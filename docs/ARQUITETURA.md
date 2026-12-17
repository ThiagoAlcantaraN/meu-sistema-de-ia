# Meu sistema de IA — Documentação Técnica e SpecDrive

## 1. Visão Geral

O **Meu sistema de IA** é uma aplicação demonstrativa modular voltada para apresentações técnicas ao vivo, organizada em cinco pilares acessíveis a partir da tela inicial (**Home**) e assistida por um agente conversacional flutuante:

1. **Arquitetura/SpecDrive**: Fluxo ponta a ponta orientado a especificações versionadas (*Spec-Driven*), matriz decisória entre técnicas, controle de acesso RBAC e trilha de auditoria.
2. **RAG (Retrieval-Augmented Generation)**: Ingestão de documentos, normalização para Markdown, segmentação em chunks com sobreposição (*overlap*), pré-filtragem RBAC e recuperação fundamentada com citações.
3. **MCP (Model Context Protocol)**: Padronização de ferramentas e conectores corporativos *read-only* ou controlados para consulta a sistemas externos em tempo real.
4. **Fine-tuning**: Estratégia de ajuste supervisionado para formatação estruturada, tom institucional e vocabulário técnico de domínio, mantendo dados sensíveis isolados.
5. **Gestão de tarefas**: Organização de backlog vinculado às especificações SpecDrive, responsáveis por perfil RBAC, prioridades e atualização de status ao vivo.

## 2. Estrutura Modular do Projeto

O código segue uma organização **por módulo (feature-first)**: cada módulo da tela tem sua pasta com a tela, as regras e os dados juntos.

- `server/`: backend Express.
  - `index.ts`: inicialização (rotas `/api`, Vite em desenvolvimento, `dist/` em produção).
  - `config.ts`: variáveis de ambiente (a `GEMINI_API_KEY` só existe aqui).
  - `routes/health.ts` e `routes/agentChat.ts`: endpoints `/api/health` e `/api/agent/chat`.
  - `ai/geminiClient.ts` e `ai/ragPrompt.ts`: cliente `@google/genai` e montagem do prompt fundamentado com citações.
- `src/app/`: `App.tsx` (estado global e navegação entre módulos) e `layout/Sidebar.tsx`.
- `src/shared/`: código usado por vários módulos.
  - `types/domain.ts`: contratos de domínio (`AppView`, `DocumentRecord`, `DocumentChunk`, `AccessProfile`, `PipelineConfig`, `AuditLogEntry`, `TaskItem`...).
  - `rbac/accessControl.ts`: perfis de acesso, matriz de permissões e `isChunkAuthorized`.
  - `components/MarkdownRenderer.tsx`.
- `src/modules/`:
  - `home/HomeView.tsx`: tela inicial com os blocos temáticos.
  - `agent-tai/`: `FloatingRobotChat.tsx` (robô flutuante) e `homeWorkflowEngine.ts` (detecção de intenção, upload guiado e atalhos).
  - `readme/ReadmeModuleView.tsx`: documentação navegável dentro da aplicação.
  - `architecture-specdrive/ArchitectureGovernanceView.tsx`: fluxo SpecDrive, matriz RBAC e auditoria.
  - `task-management/`: `TaskManagementView.tsx` e o backlog inicial `initialTasks.ts`.
  - `rag/`: `RagModuleView.tsx`; `components/` (`DocumentsPipelineView`, `AgentChatView`); `engine/` (`chunkingEngine`, `retrievalEngine`, `agentConnector`); `data/sampleDocuments.ts`.
  - `mcp/`: `McpModuleView.tsx` e o catálogo `mcpTools.ts`.
  - `fine-tuning/`: `FineTuningModuleView.tsx` e o dataset ilustrativo `fineTuningSamples.ts`.
