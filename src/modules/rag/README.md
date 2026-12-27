# RAG — Retrieval-Augmented Generation com RBAC

**O que demonstra:** uma pipeline de RAG rodando de verdade, do upload à avaliação. O documento é normalizado para Markdown (ou JSON), dividido em chunks com overlap, vira embeddings na Cohere e fica num PostgreSQL com pgvector. Antes de buscar, um grafo do LangGraph entende a pergunta (desambigua com a conversa e escolhe o modelo pela complexidade) e um cache semântico devolve a resposta pronta se a mesma pergunta já foi respondida. A busca híbrida é uma única consulta SQL, com o filtro de acesso dentro dela; o Cohere Rerank reordena os candidatos e o Claude responde citando as fontes. Os Evals medem a qualidade a cada mudança.

| Arquivo | Papel |
| --- | --- |
| `RagModuleView.tsx` | Tela do módulo: a pipeline e o chat. |
| `api/ragApi.ts` | Cliente das rotas `/api/rag/*` (documentos, chunks, busca e evals), com os tipos das respostas. |
| `components/RagPipelineView.tsx` | A pipeline como trilha de etapas; cada etapa mostra o que aconteceu no servidor. |
| `components/pipeline/SetupPanel.tsx` | Só aparece quando falta o banco ou a chave da Cohere (ou o servidor não responde), e diz o que configurar. |
| `components/pipeline/IngestStage.tsx` | Etapa 1: upload ou texto colado, parse para Markdown ou JSON e gravação em `rag.documents`. |
| `components/pipeline/ChunkingStage.tsx` | Etapa 2: chunks, overlap e o embedding de 1024 posições lido do banco, com os vizinhos calculados pelo pgvector. |
| `components/pipeline/UnderstandingStage.tsx` | Etapa 3: perguntas de exemplo (`data/exampleQuestions.ts`), a conversa em balões (`ChatBubbles.tsx`), o caminho de cada uma até a busca híbrida (`QuestionTrail.tsx`), o grafo do LangGraph e as últimas execuções de `rag.ask_runs`. |
| `components/pipeline/DocumentQueueStage.tsx` | Entre as etapas 1 e 2: a fila de documentos a indexar. |
| `components/pipeline/CacheStage.tsx` | Depois da etapa 3: os três degraus que a pergunta sobe até sair do cache ou ir para a fila, e o que está guardado. |
| `components/pipeline/QuestionQueueStage.tsx` | Entre o cache e a etapa 4: as perguntas que esperam uma vaga. |
| `components/pipeline/QueueEngine.tsx` | O desenho das duas filas: ao vivo e, depois, o replay de cada rodada. As contas ficam em `engine/queueRounds.ts`. |
| `components/pipeline/AnswerCachePanel.tsx` | O cache semântico por dentro, com os números de uso, a calibragem e o que protege a resposta guardada. |
| `components/pipeline/HybridSearchStage.tsx` | Etapa 4: full-text do Postgres (`ts_rank_cd`) + embeddings (pgvector, cosseno) fundidos por RRF, com o SQL na tela. |
| `components/pipeline/RerankingStage.tsx` | Etapa 5: Cohere Rerank sobre todos os candidatos da fusão (até 40), com quanto cada trecho subiu ou desceu. Abre sozinha com a última busca gravada. |
| `components/pipeline/StreamingStage.tsx` | Etapa 6: a resposta aparecendo enquanto é escrita, e quanto a espera diminuiu. |
| `components/pipeline/AnswerReplay.tsx` | A cena da etapa 6: a pergunta de exemplo do Entendimento tocada como um vídeo, ligando a resposta ao 1º do reranking. |
| `components/pipeline/GuardrailsOnExample.tsx` | Etapa 7: cada guardrail na pergunta de exemplo do Entendimento, com o que conferiu nela e o que faz com um erro plantado. |
| `components/LiveAnswer.tsx` | O texto ao vivo, com o passo atual e o aviso de rascunho, igual no chat, na TAI e nas etapas. |
| `components/pipeline/TableParseSection.tsx` | Dentro da etapa 1: o que faço quando o documento tem tabela. |
| `engine/markdownTables.ts` | Separa as tabelas do texto e escreve cada linha com o nome das colunas (usado também pelo servidor). |
| `engine/liveAsk.ts` | Lê a transmissão do servidor e monta o que a tela mostra. |
| `components/pipeline/StoredChunksSection.tsx` | Os chunks como estão em `rag.chunks` (texto, embedding e permissão, em `ChunkTable.tsx`), quantos cada perfil vê e, para o dono, quem vê cada seção. |
| `components/pipeline/AnswerStage.tsx` | Etapa 7: a resposta com os guardrails de entrada e de saída. |
| `components/pipeline/EvalsStage.tsx` | Etapa 8: conjunto de avaliação, rodadas, gráfico rodada anterior × nova, regressões e histórico por commit. |
| `components/pipeline/GoldenGuide.tsx`, `GoldenAnswers.tsx` e `GoldenResults.tsx` | Como o gabarito funciona, o gabarito inteiro e a resposta do agente ao lado dele, com a nota do juiz e o voto Acertou ou Errou. |
| `components/pipeline/WhatChanged.tsx` | O que a v02 do documento mudou em cada etapa (dados em `data/documentChange.ts`). |
| `components/pipeline/GuardrailPrompts.tsx` | Os prompts e as regras de código dos guardrails, lidos de `src/shared/guardrails/definitions.ts`, o mesmo arquivo que o servidor usa. |
| `components/pipeline/ObserveStage.tsx` | Etapa 9: indicadores das perguntas reais, tempo por nó, rastro de uma pergunta (`TraceWaterfall.tsx`) e a lista para revisar, que vira caso dos Evals. |
| `components/AnswerFeedback.tsx` | "A resposta ajudou?", no chat, na TAI e nas etapas que respondem. |
| `components/AgentChatView.tsx` | Chat com o agente, citações e alternância Simulador Local / API Claude. |
| `engine/chunkingEngine.ts` | Conversão TXT/MD/CSV/JSON → Markdown e chunking com overlap (usado também pelo servidor). |
| `engine/documentParser.ts` | Parse para JSON: seções com título, perfil de acesso e conteúdo em campos separados. |
| `engine/agentConnector.ts` | O chat: com o banco, chama `/api/rag/ask` (busca + rerank + Claude no servidor); sem o banco, usa o motor local. |
| `engine/retrievalEngine.ts` | Motor local de recuperação, usado só no modo sem banco. |
| `data/exampleQuestions.ts` | Todas as perguntas prontas da tela, do chat e da TAI, sobre a política de crédito. Trocou o documento da demonstração, muda só este arquivo. |
| `data/sampleDocuments.ts` | Documentos de exemplo com marcações de classificação (`<!-- rbac: Perfil -->`). |
| `data/sampleEvalCases.ts` | Perguntas de avaliação dos exemplos, com o trecho que as responde. |
| `data/goldenAnswers.ts` | O gabarito da política de crédito: 10 perguntas com a resposta certa na v01 e na v02. |
| `data/recordedRounds.json` | As três rodadas da simulação, mostradas enquanto não há rodada feita no site. |
| `engine/goldenReview.ts` | Quem acertou, o que piorou ou melhorou entre rodadas e quanto o juiz concorda com a pessoa. |

O lado do servidor está em [`server/rag/`](../../../server/rag) e o banco em [`db/`](../../../db).

**Ponto-chave para mostrar:** o filtro de acesso fica dentro do SQL da busca (`access_profile = ANY($3)`). Um chunk sem permissão nunca é candidato, nem chega ao prompt; os Evals têm casos que verificam isso a cada rodada.

**Permissão por seção:** o perfil vem de uma marcação no texto (`<!-- rbac: Perfil -->`) ou do que o dono escolhe em **Chunks gravados** (`PATCH /api/rag/documents/:id/access`). A escolha muda `rag.chunks.access_profile` na hora, sem gerar embedding de novo, e fica gravada no Markdown do documento para valer também depois de reindexar. As respostas guardadas no cache deixam de valer, porque o perfil de cada chunk entra na chave.

## Documentos, versões e consulta

- A etapa **Documento** lista `rag.documents` numa grid. A coluna **Consultar** (`rag.documents.active`) define o que o chat, a busca em todos e os Evals usam; o filtro está no SQL da busca híbrida.
- Enviar um arquivo com um nome que já existe cria a próxima versão (`rag.documents.version`): ela entra na consulta e as anteriores saem, mas continuam no banco.
- Sem documento marcado, `POST /api/rag/ask` responde que não há documentos para consultar, sem chamar a Cohere nem o Claude.

- **Limites:** texto de até 1 MB e PDF de até 15 MB. PDF escaneado é recusado, porque não há OCR.
- **Tabela em PDF:** `server/rag/pdfTables.ts` cruza a posição dos textos com as linhas e os fundos desenhados na página e remonta a grade, com célula mesclada, cabeçalho de dois níveis, faixa de título e continuação na página seguinte (inclusive a linha que o Chrome desloca quando a quebra cai numa célula mesclada). No chunking, cada linha é escrita com o nome das colunas e nunca é cortada (`engine/markdownTables.ts`). Tabela sem nenhum traço continua como texto corrido. O banco guarda só o resultado da leitura: documento enviado antes desta versão precisa ser enviado de novo.
- **CSV com perfil por linha:** cada linha vira uma seção com o seu perfil de acesso; a tabela inteira não é indexada, para uma linha restrita não aparecer num chunk aberto.
- **Documento longo:** no PDF, cabeçalho e rodapé repetidos, número de página e linhas de sumário saem, e as linhas quebradas pela margem voltam a ser um parágrafo (`server/rag/pdf.ts`). Capítulos, seções e anexos viram o título de cada chunk. Um regulamento de teste de 84 páginas virou 421 chunks em cerca de 7 segundos.

## Quem pode gastar

O site é público, e cada análise de documento ou rodada de avaliação chama a Cohere e o Claude (`server/rag/quota.ts`):

| Quem | Análises de documento e rodadas de avaliação |
|---|---|
| Visitante, sem login | Uma de cada, uma única vez; somando todos, até 7 por dia |
| Dono, com login | Até 5 por dia: se a senha vazar, o gasto para aí |

- A contagem fica em `rag.quota_uses`, com uma trava no banco para dois pedidos ao mesmo tempo não passarem do limite. O visitante é guardado só como HMAC do IP.
- Pedido recusado antes da chamada paga, ou que falhou, não conta.
- Apagar, tirar da consulta e reindexar um documento que já está no banco só com o login do dono, para ninguém desmontar o exemplo.
- As perguntas no chat seguem com o limite por IP de `server/http/rateLimit.ts`.

## Onde ver cada etapa no banco

Cada etapa da tela traz o `SELECT` pronto (botão **Copiar**) para mostrar o mesmo dado direto no Postgres:

| Etapa | Tabela | O que tem |
|---|---|---|
| Entendimento | `rag.ask_runs` | Pergunta (mascarada), pergunta reescrita, ambígua, complexidade e motivo, modelo que respondeu, tentativas, caminho, cada passo do grafo e o que o cache decidiu |
| Observar | `rag.ask_runs` | Na mesma linha: `trace_id`, `spans`, custo, fidelidade, categoria da falha e voto |
| Fila de documentos | `rag.jobs` | Um documento por linha: situação, tentativas, prazo do worker e `events`, a hora de cada passo |
| Cache | `rag.answer_cache` | Respostas guardadas: pergunta, embedding, perfil, impressão digital da base, fontes, custo evitado por acerto e validade |
| Chunking | `rag.chunks` | Texto de cada chunk, posições (`char_start`, `char_end`), `token_estimate`, `overlap_chars` e o embedding |
| Busca híbrida | `rag.queries` | Uma linha por pergunta: `created_at`, `access_profile`, `source` (pipeline, chat ou guardrails) e as listas `lexical`, `semantic` e `fused` |
| Reranking | `rag.queries.reranked` | Todos os candidatos reavaliados, com `previousRank` (posição na fusão), `rank` (depois do rerank) e a nota |

As listas são `jsonb`; `jsonb_to_recordset` transforma cada uma em linhas para juntar com `rag.chunks`. O registro guarda o perfil de acesso de quem perguntou (o site não tem login) e a pergunta já com dados pessoais mascarados.

## Observabilidade

Os Evals medem a qualidade com perguntas conhecidas; a etapa **Observar** mostra o que aconteceu com as perguntas reais.

- **Uma instrumentação, dois destinos:** cada pergunta é um trace do OpenTelemetry. Os spans ficam em `rag.ask_runs.spans` (a tela) e vão para o Azure Application Insights com o mesmo `trace_id`.
- **Sem texto na telemetria:** para o Azure vão tempos, modelos, tokens, custo e veredito. As falhas são gravadas por categoria; a mensagem original fica só no log do servidor.
- **Falha também conta:** a pergunta que quebra no meio é gravada com `verdict = 'error'` e o caminho até o nó que falhou. Ela fica fora da latência, para um erro rápido não deixar o número bonito.
- **Avaliação em produção:** toda resposta nova já passa pela verificação de fidelidade, então a média vem de todas, não de uma amostra.
- **Ciclo fechado:** voto negativo, falha, reprovação e pergunta sem trecho caem em "Para revisar", de onde viram caso dos Evals.

Os alvos (p95 até 15 s, fidelidade de 85%, falhas até 2%) só são julgados com 20 perguntas ou mais no período.

## As duas filas

| | Documentos (`server/rag/documentQueue.ts`) | Perguntas (`server/rag/questionQueue.ts`) |
|---|---|---|
| Onde fica | Tabela `rag.jobs` | Memória do servidor |
| Por quê | Quem enviou já recebeu a resposta (202); o trabalho precisa sobreviver a um reinício | Quem perguntou está com a conexão aberta; se o servidor cair, não há a quem responder |
| Quem entra | Todo envio, exemplo e reindexação | Só a pergunta que o cache não respondeu |
| Ritmo | Um worker, um documento por vez | 2 perguntas por vez; até 30 esperando, por no máximo 90 segundos |
| Falha | 3 tentativas com espera crescente; depois, DLQ (`status = 'dead'`) | Devolve o erro a quem perguntou e libera a vaga |

- **Entrega pelo menos uma vez:** se o servidor cair no meio, o prazo do trabalho vence e ele é refeito. O hash do conteúdo impede o documento duplicado.
- **`FOR UPDATE SKIP LOCKED`:** dois servidores nunca pegam o mesmo trabalho.
- **Por que não um broker:** o volume é baixo e o Postgres já existe. Com muito volume ou vários sistemas consumindo, a escolha muda.

## Cache semântico

Fica entre a análise e a busca (`server/rag/answerCache.ts`), porque ali a pergunta já foi reescrita para fazer sentido sozinha.

1. **Texto igual:** compara a pergunta normalizada, sem embedding nem modelo.
2. **Sentido parecido:** até 3 vizinhas por cosseno no pgvector, a partir de 0,60.
3. **Confirmação:** o Haiku diz se alguma pede exatamente a mesma informação.

O passo 3 é obrigatório. Na calibragem (`npx tsx scripts/calibrate-cache.ts`, 20 pares), as paráfrases ficaram entre 0,69 e 0,89 e as perguntas diferentes chegaram a 0,98 ("p99" × "p95"): nenhum corte separa os grupos. O juiz acertou os 20.

- **Acesso:** o perfil faz parte da chave, e as fontes são relidas do banco com o filtro de acesso.
- **Validade:** a chave leva a impressão digital dos chunks ativos, dos modelos e da versão da pipeline; mudou a base, a resposta antiga não é encontrada. Tudo vence em 7 dias.
- **Qualidade:** só entra resposta aprovada na verificação, de pergunta sem conversa antes.
- **Sem cache:** os Evals e as etapas Respostas e Guardrails rodam sempre a pergunta inteira.
- **Por que não Redis:** o projeto já tem pgvector e o gargalo é o modelo, não o banco. Com muito tráfego ou várias instâncias, a escolha muda.

## Custo da pipeline

O bloco acima das etapas soma o custo real de cada chamada (`server/rag/usage.ts`):

- Cohere e Anthropic informam o que cobraram em cada resposta (`meta.billed_units` e `usage`). Um medidor por operação (AsyncLocalStorage) junta essas chamadas e grava uma linha em `rag.usage_operations`.
- Os preços de tabela ficam em `server/ai/pricing.ts`; a cotação do dólar vem da AwesomeAPI (`server/ai/exchangeRate.ts`), com cache de 10 minutos.
- **Limpar** (só com o login do dono) zera a soma para uma leva nova de testes. Grava o momento em `rag.cost_resets` e a tela soma dali em diante; as linhas de `rag.usage_operations` e a cota do dia continuam como estavam.
- **Sem roteamento** é uma estimativa: o Claude Opus faz tudo, sem índice nem reranker, então os documentos inteiros vão para o prompt (≈ 4 caracteres por token). Indexar não custaria nada; cada busca e cada pergunta pagam a leitura da base inteira.

## Streaming da resposta

`POST /api/rag/ask` com `Accept: text/event-stream` transmite os passos do grafo e o texto enquanto o modelo escreve (`server/http/eventStream.ts`; os eventos estão em `src/shared/types/askStream.ts`). Sem esse cabeçalho, a mesma rota responde o JSON inteiro no fim.

- **Rascunho até conferir:** a verificação de fidelidade precisa do texto completo, então ele aparece antes dela, com aviso. Reprovado, sai da tela: vem a segunda versão (`reset`) ou o aviso no resultado final.
- **O que vale é o `done`:** histórico, cache e rastro só recebem a resposta conferida.
- **Do cache:** já está conferida e chega de uma vez, sem rascunho.
- **Medida:** `firstTextMs`, no passo `responder` de `rag.ask_runs.steps`, guarda a espera pela primeira palavra.
- **Por que SSE e não WebSocket:** só o servidor fala, numa requisição HTTP comum.

## Guardrails (etapa 7)

Rodam em toda pergunta real, no chat e na etapa **Guardrails** da pipeline (`server/rag/guardrails.ts`):

| Momento | Verificação | Se reprovar |
|---|---|---|
| Entrada | Prompt injection (padrões em português e inglês) | Bloqueia sem chamar a Cohere nem o Claude |
| Entrada | Dados pessoais (CPF, cartão, e-mail) | Mascara antes da busca, do modelo e do log |
| Recuperação | Nota mínima do rerank (0,10) | O agente diz que não encontrou |
| Saída | Citações `[Fonte N]` existentes | O texto sai da tela e entra um aviso |
| Saída | Fidelidade: um segundo Claude (Haiku) recebe a pergunta, a resposta e os trechos e confere cada afirmação. A escolha do modelo está medida em `scripts/calibrate-verifier.ts` | O texto sai da tela e entra um aviso |

Os Evals podem medir a fidelidade (opção "Medir também a fidelidade das respostas") e gravam a impressão digital do prompt de resposta, para mostrar quando ele mudou entre duas rodadas.

Com o gabarito, a rodada também mede se a resposta está **certa**. Fidelidade e acerto são coisas diferentes: uma resposta pode estar apoiada num trecho da versão antiga e, ainda assim, estar errada.

- **Juiz:** `server/rag/judge.ts` compara a resposta com o gabarito.
- **Pessoa:** o dono do site marca Acertou ou Errou, e o voto dele vale mais que o do juiz.
- **Onde fica:** o gabarito fica no código; a resposta, a nota e o voto, em `rag.eval_results.answer`.

## Testes e evals

São duas perguntas diferentes:

- **Teste: o código faz o que eu mandei?** Regras, SQL, acesso, cache e o caminho do grafo, com Postgres de verdade e modelos simulados. Dá sempre o mesmo resultado (`npm test`).
- **Eval: a resposta é boa?** Modelos de verdade, perguntas com evidência conhecida e limites de qualidade em vez de igualdade (`npm run evals`).

No CI, um único vazamento de acesso reprova. Para conferir que o gate funciona, desliguei o filtro de acesso numa cópia do código: dois vazamentos, deploy barrado.

## Limites conhecidos

- **Pergunta que compara dois assuntos:** os 4 trechos podem vir todos de um lado só. A resposta diz o que falta, mas não compara. O caminho é dividir a pergunta em duas buscas.
- **Uma afirmação sem apoio barra a resposta inteira**, mesmo com o resto certo.
- **Escala:** a busca por vetor compara todos os trechos permitidos. Serve para milhares de chunks; para milhões, a consulta precisa usar o índice HNSW.
