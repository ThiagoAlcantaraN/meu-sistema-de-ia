# Backend (Express)

Servidor Node/Express que entrega a aplicação e roda a pipeline de RAG. **As chaves e a conexão com o banco só existem aqui**: o navegador nunca as recebe.

| Arquivo | Papel |
| --- | --- |
| `index.ts` | Inicialização: aplica as migrações e serve o front-end (Vite em desenvolvimento, `dist/` em produção). |
| `app.ts` | Monta o Express com as rotas `/api`, sem abrir porta: é o que os testes de integração usam. |
| `config.ts` | Variáveis de ambiente (`DATABASE_URL`, `COHERE_API_KEY`, `ANTHROPIC_API_KEY`, `PORT`, `NODE_ENV`). |
| `db/pool.ts` | Pool do `pg` com TLS verificado; helpers para o tipo `vector`. |
| `db/migrate.ts` | Aplica `db/migrations/*.sql` em ordem, cada uma numa transação, com trava (advisory lock) e registro em `app.schema_migrations`. |
| `ai/cohere.ts` | Embeddings (`embed-v4.0`, 1024 dimensões) e rerank (`rerank-v3.5`), com nova tentativa quando a Cohere responde 429. |
| `ai/claudeClient.ts` | Cliente do SDK `@anthropic-ai/sdk`, criado só se houver chave. |
| `ai/ragPrompt.ts` | Instrução de sistema (governança e citações) e montagem do prompt com o contexto recuperado. |
| `rag/ingest.ts` | Parse, chunks, embeddings e gravação em uma transação; o mesmo conteúdo não é indexado duas vezes (hash). |
| `rag/askGraph.ts` | O caminho da pergunta como um grafo do LangGraph: guardrails de entrada → análise no Haiku (ambígua? reescreve, classifica a complexidade) → cache semântico → busca → resposta no Haiku ou no Opus → verificação, voltando ao Opus se o Haiku for reprovado. Grava cada execução em `rag.ask_runs`. |
| `rag/answerCache.ts` | Cache semântico no pgvector: texto igual, depois embedding parecido confirmado pelo Haiku. A chave leva o perfil de acesso e a impressão digital da base; só guarda resposta verificada, por 7 dias. Calibragem em `scripts/calibrate-cache.ts`. |
| `rag/pdf.ts` | Extrai o texto de um PDF com o `unpdf` (pdf.js para servidor), página por página, para a ingestão seguir como texto. Recusa arquivo que não é PDF, PDF acima de 15 MB e PDF escaneado sem texto. |
| `rag/search.ts` | A busca híbrida em uma consulta SQL (full-text + pgvector + RRF, com o filtro de acesso) e o rerank. |
| `rag/askMetrics.ts` | Indicadores das perguntas reais sobre `rag.ask_runs`: p50 e p95 por nó, custo, fidelidade, cache, falhas e votos, sempre com o tamanho da amostra. |
| `observability/tracing.ts` | OpenTelemetry: um trace por pergunta, com um span por nó do grafo e por chamada ao Claude, à Cohere e ao Postgres (convenções `gen_ai.*`). Os spans vão para `rag.ask_runs` e, com `APPLICATIONINSIGHTS_CONNECTION_STRING`, para o Application Insights. Nunca levam texto de pergunta, resposta ou trecho. |
| `rag/evals.ts` | Rodadas de avaliação: Hit@k, MRR e vazamentos de acesso por etapa, gravados com o commit do código. |
| `http/rateLimit.ts` | Limite de requisições por IP nas rotas que gastam a API. |
| `routes/rag.ts` | `/api/rag/*`: documentos, chunks, embedding, busca, evals e `POST /api/rag/ask` (o chat, pelo grafo de `rag/askGraph.ts`), `GET /api/rag/graph`, `GET /api/rag/ask-runs`, `GET /api/rag/metrics` e o voto em `POST /api/rag/ask-runs/:id/feedback`. |
| `rag/guardrails.ts` | Guardrails de entrada (prompt injection, dados pessoais) e de saída (citações, fidelidade conferida pelo Haiku, com o Opus de reserva). |
| `ai/answer.ts` | Chamada ao Claude com os trechos recuperados (fallback em recusa, erros tratados por tipo). |
| `routes/agentChat.ts` | `POST /api/agent/chat`: o Claude responde com os trechos do motor local, quando o servidor não tem o banco. |
| `routes/health.ts` | `GET /api/health`: status e o que está configurado (usado pelo smoke test do deploy). |

Em produção, o `npm run build` empacota esta pasta em `server.js` com o esbuild, e o Azure App Service roda `npm start`.
