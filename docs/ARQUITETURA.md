# Meu sistema de IA — Documentação Técnica e SpecDrive

<img src="architecture/v1.png" alt="Mapa completo da arquitetura" width="100%">

## Mapas de arquitetura

O mapa acima mostra tudo o que existe e quem fala com quem. Abaixo, um mapa por fluxo, com as setas numeradas na ordem. Todos saem de scripts (`architecture/draw.py`, `architecture/draw_flows.py` e `assets/build.py`) feitos com a Skill [arch-maps](../.claude/skills/arch-maps/SOURCE.md); para gerar de novo, rode `bash docs/architecture/render.sh` e confira cada PNG.

### Fluxos

<img src="architecture/flows/1-documento.png" alt="Fluxo 1: subir um documento" width="760">

<img src="architecture/flows/2-pergunta.png" alt="Fluxo 2: uma pergunta no chat" width="760">

<img src="architecture/flows/3-mcp.png" alt="Fluxo 3: um agente usa as tools pelo MCP" width="760">

<img src="architecture/flows/4-deploy.png" alt="Fluxo 4: deploy" width="760">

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
  - `db/` e `rag/`: conexão e migrações do Postgres (pgvector); ingestão, busca híbrida em SQL, fila de documentos no banco (`rag.jobs`), fila de perguntas em memória, evals e indicadores das perguntas.
  - `observability/tracing.ts`: OpenTelemetry; um trace por pergunta, gravado no Postgres e enviado ao Application Insights.
- `src/app/`: `App.tsx` (estado global e navegação entre módulos) e `layout/Sidebar.tsx`.
- `src/shared/`: código usado por vários módulos.
  - `types/domain.ts`: contratos de domínio (`AppView`, `DocumentRecord`, `DocumentChunk`, `AccessProfile`, `PipelineConfig`, `AuditLogEntry`, `TaskItem`...).
  - `rbac/accessControl.ts`: perfis de acesso, matriz de permissões e `isChunkAuthorized`. O `Cliente` é a pessoa de fora: só vê o que foi liberado para ele.
  - `components/MarkdownRenderer.tsx`.
  - `specdrive/`: modelo (`types.ts`), backlog real do projeto (`backlog.ts`) e indicadores (`metrics.ts`).
- `src/modules/`:
  - `home/HomeView.tsx`: tela inicial com os blocos temáticos.
  - `agent-tai/`: `OwlAssistant.tsx` e `CorujaTai.tsx` (coruja assistente flutuante) e `homeWorkflowEngine.ts` (detecção de intenção, upload guiado e atalhos).
  - `readme/ReadmeModuleView.tsx`: documentação navegável dentro da aplicação.
  - `task-management/`: `TaskManagementView.tsx` (página) e `components/` (Kanban, Roadmap, estrutura e detalhe da história).
  - `architecture-specdrive/`: `architectureData.ts` (ADR e stack) e `sections/` (uma seção da tela por arquivo).
  - `rag/`: `RagModuleView.tsx`; `components/` (`RagPipelineView`, `pipeline/` com as etapas, `AgentChatView`); `api/ragApi.ts`; `engine/` (`chunkingEngine`, `documentParser`, `markdownTables`, `retrievalEngine`, `agentConnector`); `data/sampleDocuments.ts`.
  - `mcp/`: `McpModuleView.tsx` e o catálogo `mcpTools.ts`.
  - `fine-tuning/`: `FineTuningModuleView.tsx`, o dataset ilustrativo `fineTuningSamples.ts` e o simulador few-shot (`engine/`, `components/`, `data/`), com a rota em `server/routes/fineTuning.ts`.
