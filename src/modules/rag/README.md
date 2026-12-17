# RAG — Retrieval-Augmented Generation com RBAC

**O que demonstra:** o pipeline completo de RAG. O documento é ingerido, normalizado para Markdown, dividido em chunks com sobreposição e filtrado por perfil de acesso **antes** de qualquer trecho chegar ao modelo. A resposta cita as fontes no formato `[Chunk #XX]`.

| Arquivo | Papel |
| --- | --- |
| `RagModuleView.tsx` | Tela do módulo: junta o pipeline de documentos e o chat. |
| `components/RagPipelineView.tsx` | A pipeline como trilha de etapas (bolinhas ligadas por linha); clicar numa etapa abre o detalhe embaixo. |
| `components/pipeline/PipelineStepper.tsx` | A trilha de bolinhas, reutilizável para as próximas etapas. |
| `components/pipeline/IngestStage.tsx` | Etapa 1: receber o documento (arquivo, texto colado ou exemplo) e fazer o parse para Markdown ou JSON, com o porquê de cada formato. |
| `components/pipeline/ChunkingStage.tsx` | Etapa 2: tamanho, overlap e perfil padrão, e inspeção dos chunks gerados. |
| `components/AgentChatView.tsx` | Chat com o agente, citações e alternância Simulador Local / API Gemini. |
| `engine/chunkingEngine.ts` | Conversão TXT/MD/CSV/JSON → Markdown e chunking com overlap. |
| `engine/documentParser.ts` | Parse para JSON: as seções do documento com título, perfil de acesso e conteúdo em campos separados. |
| `engine/retrievalEngine.ts` | Ranqueamento lexical com **pré-filtro RBAC** obrigatório. |
| `engine/agentConnector.ts` | Ponte com o backend (`/api/agent/chat`) ou simulador extrativo offline. |
| `data/sampleDocuments.ts` | Documentos de exemplo com marcações de classificação (`<!-- rbac: Perfil -->`). |

**Real vs. simulado:** chunking, RBAC e recuperação são lógica real rodando no navegador. A geração usa o Gemini de verdade quando o servidor tem `GEMINI_API_KEY` (ver [`server/`](../../../server)); sem a chave, usa o simulador local.

**Ponto-chave para mostrar:** `isChunkAuthorized` em [`shared/rbac/accessControl.ts`](../../shared/rbac/accessControl.ts) é aplicado em `retrievalEngine.ts`. Um chunk sem permissão nunca vai para o prompt.
