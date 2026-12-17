# Meu sistema de IA — Documentação Técnica e SpecDrive

## 1. Visão Geral

O **Meu sistema de IA** é uma aplicação demonstrativa modular voltada para apresentações técnicas ao vivo, organizada em cinco pilares acessíveis a partir da tela inicial (**Home**) e assistida por um agente conversacional flutuante:

1. **Arquitetura/SpecDrive**: Fluxo ponta a ponta orientado a especificações versionadas (*Spec-Driven*), matriz decisória entre técnicas, controle de acesso RBAC e trilha de auditoria.
2. **RAG (Retrieval-Augmented Generation)**: Ingestão de documentos, normalização para Markdown, segmentação em chunks com sobreposição (*overlap*), pré-filtragem RBAC e recuperação fundamentada com citações.
3. **MCP (Model Context Protocol)**: Padronização de ferramentas e conectores corporativos *read-only* ou controlados para consulta a sistemas externos em tempo real.
4. **Fine-tuning**: Estratégia de ajuste supervisionado para formatação estruturada, tom institucional e vocabulário técnico de domínio, mantendo dados sensíveis isolados.
5. **Gestão de tarefas**: Organização de backlog vinculado às especificações SpecDrive, responsáveis por perfil RBAC, prioridades e atualização de status ao vivo.

## 2. Estrutura Modular do Projeto

- `src/types/rag.ts`: Contratos e modelos de domínio (`AppView`, `DocumentRecord`, `DocumentChunk`, `AccessProfile`, `PipelineConfig`, `HomeConversationItem`, `AuditLogEntry`, `TaskItem`).
- `src/services/chunkingEngine.ts`: Conversão de formatos (`.txt`, `.md`, `.csv`, `.json`) em Markdown estruturado e cálculo de chunks com rastreamento de *overlap*.
- `src/services/retrievalEngine.ts`: Ranqueamento híbrido com **pré-filtragem RBAC obrigatória** antes de enviar trechos ao modelo.
- `src/services/homeWorkflowEngine.ts`: Orquestrador conversacional do widget flutuante do agente (detecção de intenção de upload guiado, consultas RAG e atalhos entre módulos).
- `src/services/agentConnector.ts`: Conector único alternando entre o **Simulador RAG Local** e a **API Gemini** via Express (`/api/agent/chat`).
- `src/data/sampleDocuments.ts` e `src/data/topicModulesData.ts`: Dados técnicos pré-carregados de RAG, catálogo de ferramentas MCP, dataset ilustrativo de Fine-tuning e tarefas iniciais SpecDrive.
- `src/components/`:
  - `HomeView.tsx`: Tela inicial com os cinco blocos temáticos iniciando por `Arquitetura/SpecDrive`.
  - `FloatingRobotChat.tsx`: Botão flutuante do robô com janela conversacional no estilo WhatsApp.
  - `ArchitectureGovernanceView.tsx`: Visão **Arquitetura/SpecDrive** com fluxo interativo, matriz RBAC e auditoria da sessão.
  - `RagModuleView.tsx`: Consolida `DocumentsPipelineView` (Markdown + chunks) e `AgentChatView` (perguntas e respostas com citações).
  - `McpModuleView.tsx`: Inspeção e simulação interativa de chamadas MCP.
  - `FineTuningModuleView.tsx`: Curadoria de dataset JSONL, hiperparâmetros e critérios de avaliação.
  - `TaskManagementView.tsx`: Gestão de tarefas vinculadas às especificações SpecDrive e perfis RBAC.
