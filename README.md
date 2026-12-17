# Meu sistema de IA

Plataforma modular de **demonstração técnica** de IA aplicada: pipeline **RAG com controle de acesso RBAC**, **MCP** (Model Context Protocol), **Fine-tuning**, **Arquitetura/SpecDrive** e **Gestão de tarefas**, com um agente conversacional (**TAI**) disponível na Home.

Protótipo gerado inicialmente no Google AI Studio, versionado no GitHub e publicado na Azure.

🌐 **Aplicação publicada:** https://meu-sistema-de-ia.azurewebsites.net

[![CI/CD Azure App Service](https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/actions/workflows/azure-webapp.yml/badge.svg)](https://github.com/ThiagoAlcantaraN/meu-sistema-de-ia/actions/workflows/azure-webapp.yml)

> ⚠️ **Segurança:** chaves reais (ex.: `GEMINI_API_KEY`) ficam **somente no backend** (`server.ts`), lidas de variáveis de ambiente. Nenhuma chave é enviada ao navegador nem versionada neste repositório. Use `.env.example` como modelo e nunca faça commit do seu `.env`.

---

## Módulos

| Módulo | O que demonstra |
| --- | --- |
| **Home + agente TAI** | Tela inicial com os blocos temáticos e o agente flutuante (upload guiado, consultas RAG e atalhos entre módulos). |
| **Readme** | Documentação técnica navegável dentro da própria aplicação. |
| **Arquitetura/SpecDrive** | Fluxo orientado a especificações, matriz decisória entre técnicas, matriz RBAC e trilha de auditoria. |
| **Gestão de tarefas** | Backlog vinculado às specs, responsáveis por perfil RBAC, prioridades e status. |
| **RAG** | Ingestão de documentos, conversão para Markdown, chunking com overlap, pré-filtragem RBAC e respostas com citações. |
| **MCP** | Catálogo e simulação de chamadas a ferramentas/conectores corporativos. |
| **Fine-tuning** | Curadoria de dataset JSONL, hiperparâmetros e critérios de avaliação. |

## Estrutura de pastas

```
.
├── server.ts                 # Express: /api/health, /api/agent/chat (Gemini no servidor) + Vite/dist
├── index.html
├── vite.config.ts
├── docs/
│   └── ARQUITETURA.md        # Documentação técnica e SpecDrive
└── src/
    ├── App.tsx / main.tsx    # Shell da aplicação e navegação entre módulos
    ├── components/           # Views de cada módulo (Home, RAG, MCP, Fine-tuning, Tarefas, ...)
    ├── services/
    │   ├── agentConnector.ts     # Alterna entre Simulador Local e API real (/api/agent/chat)
    │   ├── chunkingEngine.ts     # Conversão para Markdown e chunking
    │   ├── retrievalEngine.ts    # Ranqueamento com pré-filtro RBAC
    │   └── homeWorkflowEngine.ts # Orquestração do agente TAI
    ├── data/                 # Documentos de exemplo, catálogo MCP, dataset e tarefas iniciais
    └── types/rag.ts          # Contratos e tipos de domínio
```

## Simulado vs. pronto para API real

| Componente | Status |
| --- | --- |
| Agente RAG (`/api/agent/chat`) | **Pronto para API real**: usa `@google/genai` no servidor quando `GEMINI_API_KEY` está definida. Sem chave, cai no **Simulador RAG Local** (determinístico, offline). |
| Chunking, Markdown e recuperação com RBAC | Executados localmente no navegador (lógica real, dados de exemplo). |
| MCP | **Simulado** — catálogo e chamadas ilustrativas, sem conexão a sistemas externos. |
| Fine-tuning | **Simulado** — dataset e parâmetros ilustrativos; nenhum job de treinamento é disparado. |
| Arquitetura/SpecDrive, Gestão de tarefas, auditoria | **Simulados** em memória (sem persistência/banco de dados). |

## Como rodar localmente

**Pré-requisitos:** Node.js 22+ (recomendado 24 LTS, mesma versão do deploy) e npm.

```bash
# 1. Instalar dependências
npm install

# 2. Criar o arquivo de ambiente a partir do modelo
cp .env.example .env
#    (opcional) preencha GEMINI_API_KEY no .env para usar a API real

# 3. Rodar em desenvolvimento (Express + Vite em http://localhost:3000)
npm run dev
```

Outros comandos:

| Comando | Descrição |
| --- | --- |
| `npm run build` | Gera o front-end em `dist/` e empacota o servidor em `server.js` (esbuild). |
| `npm run lint` | Checagem de tipos TypeScript (`tsc --noEmit`). |
| `npm run preview` | Pré-visualiza o build estático com o Vite. |
| `NODE_ENV=production npm start` | Sobe o servidor de produção (`node server.js`), servindo `dist/` e a API. Requer `npm run build` antes. |

## Variáveis de ambiente

Veja [`.env.example`](.env.example). Todas são lidas apenas pelo servidor:

- `GEMINI_API_KEY` — chave da API Gemini (opcional; sem ela o modo simulado é usado).
- `PORT` — porta do Express (padrão `3000`).
- `APP_URL` — URL pública da aplicação (opcional).

## Deploy (CI/CD Azure)

O pipeline [`.github/workflows/azure-webapp.yml`](.github/workflows/azure-webapp.yml) roda build e checagem de tipos em todo PR e push. Em push na `main`, publica no **Azure App Service (Linux, Node 24 LTS)** com login via **OIDC**, sem senhas salvas no GitHub. A `GEMINI_API_KEY` fica só nas App Settings do App Service.

- **URL de produção:** https://meu-sistema-de-ia.azurewebsites.net (health check: [`/api/health`](https://meu-sistema-de-ia.azurewebsites.net/api/health))
- **Plano:** F1 (gratuito). A aplicação "dorme" sem uso, e o primeiro acesso depois disso pode levar alguns segundos.
- **Setup da infraestrutura e dos secrets:** [`docs/DEPLOY_AZURE.md`](docs/DEPLOY_AZURE.md)

## Próximos passos

- Substituir os módulos simulados (MCP, Fine-tuning, persistência de tarefas/auditoria) por integrações reais.
