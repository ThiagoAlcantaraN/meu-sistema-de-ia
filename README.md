<img src="docs/assets/banner.png" alt="Meu sistema de IA" width="100%">

# Meu sistema de IA

**Portfólio técnico interativo de IA aplicada.** Um sistema publicado e funcionando que reúne, num só lugar, os conhecimentos e as implementações que já apliquei em projetos: RAG com controle de acesso, MCP, Fine-tuning, arquitetura orientada a especificações e entrega contínua na nuvem.

🌐 **Acesse:** https://meu-sistema-de-ia.azurewebsites.net

[![CI/CD Azure App Service](https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/actions/workflows/azure-webapp.yml/badge.svg)](https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/actions/workflows/azure-webapp.yml)

<p align="center"><img src="docs/assets/hld-light.png" alt="Visão rápida da arquitetura" width="720"></p>

O mapa completo e os fluxos estão em [docs/ARQUITETURA.md](docs/ARQUITETURA.md#mapas-de-arquitetura), desenhados por script com a Skill [arch-maps](.claude/skills/arch-maps/SOURCE.md).

---

## Sobre este projeto

Em vez de só descrever experiências num currículo, este projeto **mostra** como elas funcionam. Cada módulo da aplicação reproduz, em escala de demonstração, um tipo de solução que implementei em projetos reais. O código fica aberto para quem quiser ver como foi construído.

O objetivo é que ele funcione ao mesmo tempo como:

- **site pessoal e currículo técnico**, que vai evoluir para incluir minha trajetória e os projetos em que atuei;
- **vitrine prática** para entrevistas: dá para navegar pela aplicação ao vivo e abrir o código de cada parte;
- **laboratório** para testar e documentar novas técnicas.

> Os documentos, ferramentas e dados usados nas demonstrações são **fictícios**, criados para representar os cenários sem expor informações de clientes ou empresas.

## O que este projeto demonstra

| Área | Onde aparece |
| --- | --- |
| **RAG (Retrieval-Augmented Generation)** | Ingestão, conversão para Markdown, chunking com overlap, recuperação e respostas com citação das fontes. |
| **Segurança e governança em IA** | Filtro RBAC aplicado *antes* do modelo, chave da API só no backend, trilha de auditoria. |
| **MCP (Model Context Protocol)** | Ferramentas corporativas com contrato JSON Schema, modo read-only/controlado, permissão, timeout e rate limit. |
| **Fine-tuning** | Quando ajustar um modelo × quando usar RAG, curadoria de dataset, sanitização de PII, SFT/LoRA. |
| **Arquitetura e produto** | Decisão arquitetural documentada (ADR), backlog em épicos, features e histórias, roadmap por release. |
| **Desenvolvimento full-stack** | React 19 + TypeScript + Vite no front-end, Node/Express no backend, SDK `@anthropic-ai/sdk`. |
| **Testes e qualidade de IA** | Testes automatizados com um Postgres de verdade e evals no CI, que bloqueiam o deploy quando a qualidade do RAG cai. |
| **DevOps e nuvem** | CI/CD com GitHub Actions, deploy no Azure App Service com login OIDC (sem senhas no repositório). |

## Guia rápido pelo código

Para quem quer ir direto ao ponto:

| Quero ver... | Abra |
| --- | --- |
| Como o documento vira chunks | [`src/modules/rag/engine/chunkingEngine.ts`](src/modules/rag/engine/chunkingEngine.ts) |
| Onde o RBAC bloqueia trechos antes do modelo | [`src/shared/rbac/accessControl.ts`](src/shared/rbac/accessControl.ts) e [`src/modules/rag/engine/retrievalEngine.ts`](src/modules/rag/engine/retrievalEngine.ts) |
| O prompt com regras de governança e citações | [`server/ai/ragPrompt.ts`](server/ai/ragPrompt.ts) |
| A chamada real ao modelo (Claude) | [`server/routes/agentChat.ts`](server/routes/agentChat.ts) |
| A busca híbrida em uma consulta SQL (pgvector + full-text + RRF) | [`server/rag/search.ts`](server/rag/search.ts) |
| As filas de documentos e de perguntas | [`server/rag/documentQueue.ts`](server/rag/documentQueue.ts) e [`questionQueue.ts`](server/rag/questionQueue.ts) |
| As tabelas de um PDF remontadas célula a célula | [`server/rag/pdfTables.ts`](server/rag/pdfTables.ts) |
| A resposta transmitida enquanto é escrita | [`server/http/eventStream.ts`](server/http/eventStream.ts) e [`liveAsk.ts`](src/modules/rag/engine/liveAsk.ts) |
| O esquema do banco vetorial | [`db/migrations/`](db/migrations) |
| Como a chave da API fica protegida | [`server/config.ts`](server/config.ts) e [`server/ai/claudeClient.ts`](server/ai/claudeClient.ts) |
| O catálogo de ferramentas MCP | [`src/modules/mcp/mcpTools.ts`](src/modules/mcp/mcpTools.ts) |
| A página Produtos: o caminho do roadmap ao card pronto, os cases e as calculadoras | [`src/modules/produtos/`](src/modules/produtos) |
| O agente TAI e a detecção de intenção | [`src/modules/agent-tai/`](src/modules/agent-tai) |
| Os testes: regras isoladas e a API inteira com banco | [`tests/unit/`](tests/unit) e [`tests/integration/`](tests/integration) |
| O que reprova a qualidade do RAG no CI | [`scripts/eval-gate.ts`](scripts/eval-gate.ts) e [`evals/thresholds.json`](evals/thresholds.json) |
| O pipeline de CI/CD | [`.github/workflows/azure-webapp.yml`](.github/workflows/azure-webapp.yml) |
| A decisão de arquitetura (ADR) e a stack | [`src/modules/architecture-specdrive/architectureData.ts`](src/modules/architecture-specdrive/architectureData.ts) |
| O backlog SpecDrive (épicos, features, histórias) | [`src/shared/specdrive/backlog.ts`](src/shared/specdrive/backlog.ts) |

Cada pasta de módulo tem um `README.md` curto explicando o que ela demonstra, os arquivos principais e o que é real ou simulado.

## Estrutura de pastas

O código é organizado **por módulo**: tudo o que pertence a uma funcionalidade (tela, regras e dados) fica na mesma pasta.

```
.
├── server/                       # Backend Node/Express (a chave da API só existe aqui)
│   ├── index.ts                  #   inicialização do servidor
│   ├── config.ts                 #   variáveis de ambiente
│   ├── routes/                   #   /api/health e /api/agent/chat
│   └── ai/                       #   Claude, Cohere e montagem do prompt RAG
├── src/                          # Front-end React + TypeScript
│   ├── main.tsx                  #   ponto de entrada
│   ├── app/                      #   App.tsx (estado e navegação) e layout/Sidebar
│   ├── modules/                  #   um diretório por módulo da aplicação
│   │   ├── home/                 #     tela inicial
│   │   ├── profile/              #     "Quem sou eu": foto e histórico profissional
│   │   ├── agent-tai/            #     agente conversacional flutuante
│   │   ├── readme/               #     documentação dentro da aplicação
│   │   ├── architecture-specdrive/
│   │   ├── task-management/
│   │   ├── rag/                  #     components/ · engine/ · data/
│   │   ├── mcp/
│   │   └── fine-tuning/
│   ├── assets/                   #   imagens (foto de perfil)
│   └── shared/                   #   código usado por vários módulos
│       ├── types/domain.ts       #     contratos de domínio
│       ├── rbac/accessControl.ts #     perfis e regras de acesso
│       ├── specdrive/            #     backlog do produto: épicos, features e histórias
│       ├── telemetry/            #     Microsoft Clarity e Azure Application Insights
│       └── components/           #     componentes reutilizáveis
├── tests/                        # unit/ (regras isoladas) e integration/ (API + Postgres)
├── evals/thresholds.json         # Limites de qualidade do RAG no CI
├── docs/                         # Arquitetura e guia de deploy
├── scripts/azure-setup.sh        # Provisionamento da Azure + OIDC
└── .github/workflows/            # CI/CD
```

## Módulos: real × simulado

| Módulo | O que mostra | Status |
| --- | --- | --- |
| **Home + agente TAI** | Entrada da aplicação e agente que entende pedidos como "quero subir um documento". | Detecção de intenção por regras; perguntas usam o pipeline RAG. |
| **RAG** | Pipeline completo, do upload à resposta com citações. | **Real.** Documentos e chunks num PostgreSQL com pgvector, embeddings e rerank da Cohere, busca híbrida em SQL, evals por rodada, respostas do Claude e observabilidade de cada pergunta com OpenTelemetry. Sem as chaves, a tela diz o que falta. |
| **Arquitetura/SpecDrive** | Por que um monólito modular (ADR com alternativas e trade-offs), stack por camada, método SpecDrive e pipeline de IA com RBAC. | Conteúdo real do projeto; matriz RBAC real; auditoria em memória. |
| **Gestão de tarefas** | Kanban e roadmap do backlog real: épicos, features e histórias, divisão Eu × IA e o commit de cada entrega. | **Real**: é o histórico do próprio projeto, mantido em código. |
| **MCP** | Ferramentas com contrato, permissão e limites. | Chamadas **simuladas**; checagem de permissão real. |
| **Fine-tuning** | Quando ajustar um modelo e um simulador com exemplos no prompt: valida o `.jsonl`, aponta contradições e compara antes e depois. | **Treino simulado**: os pesos não mudam. As respostas, os acertos e os custos da comparação são de chamadas reais. |
| **Readme** | Documentação e roteiro de demonstração. | Conteúdo estático. |

## Como rodar localmente

**Pré-requisitos:** Node.js 22+ (recomendado 24 LTS, a mesma versão do deploy) e npm.

```bash
# 1. Instalar dependências
npm install

# 2. Criar o arquivo de ambiente a partir do modelo
cp .env.example .env
#    preencha DATABASE_URL e COHERE_API_KEY (pipeline de RAG) e ANTHROPIC_API_KEY (chat) no .env

# 3. Rodar em desenvolvimento (Express + Vite em http://localhost:3000)
npm run dev
```

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento com hot reload. |
| `npm run build` | Gera o front-end em `dist/` e empacota o servidor em `server.js` (esbuild). |
| `npm test` | Testes automatizados. Não precisam de chave, de Docker nem do banco do `.env`: um Postgres com pgvector sobe junto, e a rede da Cohere e do Claude é simulada. |
| `npm run evals` | Avalia o RAG com os modelos de verdade, num banco descartável, e reprova se a qualidade ficar abaixo dos limites. Gasta cerca de US$ 0,15. |
| `npm run dev:local` | O site inteiro com um banco descartável, para testar documentos sem gravar no banco do `.env`. O texto ainda vai para a Cohere e o Claude. |
| `npm run lint` | Checagem de tipos TypeScript (`tsc --noEmit`). |
| `NODE_ENV=production npm start` | Sobe o servidor de produção (`node server.js`). Requer `npm run build` antes. |

### Variáveis de ambiente

Veja [`.env.example`](.env.example). Todas são lidas **apenas pelo servidor**, menos as `VITE_*`, que são públicas e entram no JavaScript do site:

- `DATABASE_URL`: PostgreSQL com pgvector (prepare com `db/setup/000_admin_setup.sql`; as tabelas são criadas pelas migrações ao subir o servidor).
- `COHERE_API_KEY`: embeddings e reranking da pipeline de RAG.
- `ANTHROPIC_API_KEY`: o Claude que responde no chat (opcional; sem ela o simulador local é usado).
- `PORT`: porta do Express (padrão `3000`).
- `APP_URL`: URL pública da aplicação (opcional).
- `VITE_CLARITY_PROJECT_ID` e `VITE_APPINSIGHTS_CONNECTION_STRING`: telemetria do front-end (opcionais; sem elas, nada é carregado). Em produção ficam nas Variables do GitHub, porque o build roda lá.
- `APPLICATIONINSIGHTS_CONNECTION_STRING`: envia o rastro das perguntas do RAG ao Azure Application Insights (opcional; sem ela, o rastro fica só no banco).

> ⚠️ **Segurança:** nenhuma chave secreta é enviada ao navegador nem versionada neste repositório. Em produção, ela fica nas configurações do Azure App Service.

## Deploy (CI/CD Azure)

O pipeline [`.github/workflows/azure-webapp.yml`](.github/workflows/azure-webapp.yml) roda checagem de tipos, build e testes em todo pull request e push, e os evals quando o RAG muda. Se algo reprova, o deploy não sai. Em push na `main`, publica no **Azure App Service (Linux, Node 24 LTS)** com login via **OIDC** e, no fim, testa o `/api/health`.

- **Produção:** https://meu-sistema-de-ia.azurewebsites.net ([`/api/health`](https://meu-sistema-de-ia.azurewebsites.net/api/health))
- **Plano:** F1 (gratuito). A aplicação "dorme" sem uso, e o primeiro acesso depois disso pode levar alguns segundos.
- **Infraestrutura e secrets:** [`docs/DEPLOY_AZURE.md`](docs/DEPLOY_AZURE.md)
- **Arquitetura detalhada:** [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md)

## Evolução planejada

- [ ] Página **Sobre / Currículo**, com trajetória, formação e competências.
- [ ] Seção de **projetos**, ligando cada experiência ao módulo que a demonstra.
- [ ] Trocar os módulos simulados (MCP, Fine-tuning, persistência de tarefas e auditoria) por integrações reais.

---

Protótipo iniciado no Google AI Studio e evoluído, organizado e publicado com GitHub Actions e Azure.
