# Deploy na Azure (CI/CD com GitHub Actions)

## Visão geral

```
push/PR na main ──► build ─── npm ci · tsc · vite build · esbuild ──┐
                ├─► test ──── testes com Postgres + pgvector ───────┼─► deploy (só main) ──► Azure App Service
                └─► changes ► evals (só se o RAG mudou) ────────────┘   login OIDC            (Linux, Node 24 LTS)
                                                                        zip deploy · smoke test /api/health
```

- **Workflow:** [`.github/workflows/azure-webapp.yml`](../.github/workflows/azure-webapp.yml)
- **Hospedagem:** Azure App Service Linux. O projeto tem backend Express (`server/`) que guarda as chaves e a conexão com o banco, por isso não é um site estático.
- **Autenticação GitHub → Azure:** OIDC (federated credentials). Não há senha, client secret nem publish profile salvos no GitHub.
- **Permissão:** a identidade do pipeline tem só o papel *Website Contributor*, limitado ao Web App.

## Onde ficam as configurações

| Item | Onde | Observação |
| --- | --- | --- |
| `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | GitHub → Settings → Secrets | Identificadores do login OIDC (não são senhas). |
| `AZURE_WEBAPP_NAME` | GitHub → Settings → Variables | Enquanto não existir, o job de deploy é pulado (só o build roda). |
| `COHERE_API_KEY`, `ANTHROPIC_API_KEY` | GitHub → Settings → Secrets | Usadas só pelo job de evals. Sem elas, os evals são pulados com um aviso e o resto segue. |
| `VITE_CLARITY_PROJECT_ID`, `VITE_APPINSIGHTS_CONNECTION_STRING` | GitHub → Settings → Variables | Telemetria do front-end. Entram no build, por isso não funcionam nas App Settings. Opcionais. |
| `DATABASE_URL` | **App Service → Configuração (App Settings)** | Postgres com pgvector (`meu_sistema_ia`). Nunca no GitHub nem no código. |
| `COHERE_API_KEY` | **App Service → Configuração (App Settings)** | Embeddings e reranking da pipeline de RAG. |
| `ANTHROPIC_API_KEY` | **App Service → Configuração (App Settings)** | Respostas do chat (Claude). Opcional: sem ela o app usa o Simulador RAG Local. |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | **App Service → Configuração (App Settings)** | O servidor envia o rastro (traces) das perguntas do RAG. Opcional: sem ela, o rastro fica só no banco. |
| `APPINSIGHTS_APP_ID` | **App Service → Configuração (App Settings)** | Leitura das métricas pelo servidor, sem chave: usa a identidade gerenciada do App Service com o papel *Monitoring Reader* no recurso. Opcional. |
| `NODE_ENV=production`, `SCM_DO_BUILD_DURING_DEPLOYMENT=false` | App Service → App Settings | Definidos pelo script de setup. |

## Setup inicial (uma vez)

Pré-requisitos: `az login` e `gh auth login` feitos.

```bash
APP_NAME=meu-sistema-de-ia-<sufixo-unico> SKU=F1 bash scripts/azure-setup.sh
```

O script [`scripts/azure-setup.sh`](../scripts/azure-setup.sh):

1. cria o resource group, o App Service Plan Linux e o Web App (Node 24 LTS, HTTPS-only, TLS 1.2, FTP desligado);
2. cria um app registration no Entra ID com federated credential para `repo:<owner>/<repo>:environment:production`;
3. dá o papel *Website Contributor* só no Web App;
4. cria o environment `production` no GitHub e grava os secrets e a variable acima.

Variáveis opcionais: `RESOURCE_GROUP`, `LOCATION` (padrão `brazilsouth`), `PLAN_NAME`, `SKU` (`F1` gratuito ou `B1` pago), `RUNTIME`.

Depois, configure o banco e as chaves:

```bash
az webapp config appsettings set -g rg-meu-sistema-de-ia -n <APP_NAME> --settings DATABASE_URL=<url> COHERE_API_KEY=<chave> ANTHROPIC_API_KEY=<chave>
```

## Rodando o pipeline

- **Automático:** todo push na `main` gera o build e faz o deploy. Pull requests não publicam.
- **Manual:** `gh workflow run "CI/CD Azure App Service" --ref main`
- O último passo chama `/api/health` e falha se a aplicação não responder.

## Testes e evals no CI

- **`test`** roda em todo push e pull request, com um container `pgvector/pgvector`. Não usa chave nem chama API paga.
- **`changes`** compara com a última execução aprovada da `main` e diz se algo do RAG mudou ([`scripts/ci-rag-changed.sh`](../scripts/ci-rag-changed.sh)).
- **`evals`** só roda nesse caso, ou quando o pipeline é disparado à mão. Indexa os documentos de exemplo num banco vazio, faz as perguntas com os modelos de verdade e compara com [`evals/thresholds.json`](../evals/thresholds.json). Custa cerca de US$ 0,15.
- **`deploy`** só sai com build e testes aprovados, e com os evals aprovados ou dispensados.

## Custos

- **F1 (Free):** gratuito, com 60 minutos de CPU por dia e sem *Always On*. A aplicação "dorme" sem uso. Bom para demonstração.
- **B1 (Basic):** pago (cobrança mensal), sem limite diário de CPU. Para mudar de plano: `az appservice plan update -g rg-meu-sistema-de-ia -n plan-meu-sistema-de-ia --sku B1`.

## Remover tudo

```bash
az group delete -n rg-meu-sistema-de-ia
az ad app delete --id <AZURE_CLIENT_ID>
```
