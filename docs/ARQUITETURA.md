# Meu sistema de IA — Documentação Técnica e SpecDrive

## 1. Visão Geral

O **Meu sistema de IA** é uma aplicação demonstrativa modular voltada para apresentações técnicas ao vivo, organizada em cinco pilares acessíveis a partir da tela inicial (**Home**) e assistida por um agente conversacional flutuante:

1. **Arquitetura/SpecDrive**: Decisão arquitetural (ADR-001, monólito modular), stack por camada, método SpecDrive, fluxo do pipeline de IA, matriz decisória entre técnicas, controle de acesso RBAC e trilha de auditoria.
2. **RAG (Retrieval-Augmented Generation)**: Ingestão de documentos, normalização para Markdown, segmentação em chunks com sobreposição (*overlap*), pré-filtragem RBAC e recuperação fundamentada com citações.
3. **MCP (Model Context Protocol)**: Padronização de ferramentas e conectores corporativos *read-only* ou controlados para consulta a sistemas externos em tempo real.
4. **Fine-tuning**: Estratégia de ajuste supervisionado para formatação estruturada, tom institucional e vocabulário técnico de domínio, mantendo dados sensíveis isolados.
5. **Gestão de tarefas**: Kanban, roadmap e estrutura hierárquica (épico → feature → história) do backlog real do projeto, com divisão de trabalho entre mim e a IA e evidências de entrega.

## 2. Estrutura Modular do Projeto

O código segue uma organização **por módulo (feature-first)**: cada módulo da tela tem sua pasta com a tela, as regras e os dados juntos.

- `server/`: backend Express.
  - `index.ts`: inicialização (rotas `/api`, Vite em desenvolvimento, `dist/` em produção).
  - `config.ts`: variáveis de ambiente (`DATABASE_URL`, `COHERE_API_KEY` e `ANTHROPIC_API_KEY` só existem aqui).
  - `routes/health.ts` e `routes/agentChat.ts`: endpoints `/api/health` e `/api/agent/chat`.
  - `ai/claudeClient.ts`, `ai/cohere.ts` e `ai/ragPrompt.ts`: cliente `@anthropic-ai/sdk`, embeddings e rerank da Cohere e o prompt fundamentado com citações.
  - `db/` e `rag/`: conexão e migrações do Postgres (pgvector); ingestão, busca híbrida em SQL e evals.
- `src/app/`: `App.tsx` (estado global e navegação entre módulos) e `layout/Sidebar.tsx`.
- `src/shared/`: código usado por vários módulos.
  - `types/domain.ts`: contratos de domínio (`AppView`, `DocumentRecord`, `DocumentChunk`, `AccessProfile`, `PipelineConfig`, `AuditLogEntry`, `TaskItem`...).
  - `rbac/accessControl.ts`: perfis de acesso, matriz de permissões e `isChunkAuthorized`.
  - `components/MarkdownRenderer.tsx`.
  - `specdrive/`: modelo (`types.ts`), backlog real do projeto (`backlog.ts`) e indicadores (`metrics.ts`).
- `src/modules/`:
  - `home/HomeView.tsx`: tela inicial com os blocos temáticos.
  - `agent-tai/`: `OwlAssistant.tsx` e `CorujaTai.tsx` (coruja assistente flutuante) e `homeWorkflowEngine.ts` (detecção de intenção, upload guiado e atalhos).
  - `readme/ReadmeModuleView.tsx`: documentação navegável dentro da aplicação.
  - `task-management/`: `TaskManagementView.tsx` (página) e `components/` (Kanban, Roadmap, estrutura e detalhe da história).
  - `architecture-specdrive/`: `architectureData.ts` (ADR e stack) e `sections/` (uma seção da tela por arquivo).
  - `rag/`: `RagModuleView.tsx`; `components/` (`RagPipelineView`, `pipeline/` com as etapas, `AgentChatView`); `api/ragApi.ts`; `engine/` (`chunkingEngine`, `documentParser`, `retrievalEngine`, `agentConnector`); `data/sampleDocuments.ts`.
  - `mcp/`: `McpModuleView.tsx` e o catálogo `mcpTools.ts`.
  - `fine-tuning/`: `FineTuningModuleView.tsx` e o dataset ilustrativo `fineTuningSamples.ts`.
