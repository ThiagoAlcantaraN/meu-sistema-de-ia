#!/usr/bin/env bash
# Provisiona a infraestrutura Azure e conecta o GitHub Actions via OIDC.
#
# Pré-requisitos: Azure CLI (`az login`) e GitHub CLI (`gh auth login`) autenticados,
# executado a partir da raiz do repositório clonado.
#
# Uso (valores padrão entre parênteses):
#   APP_NAME=meu-sistema-de-ia-xyz SKU=F1 bash scripts/azure-setup.sh
#
# Idempotente na medida do possível: recursos já existentes são reaproveitados.
set -euo pipefail
# Git Bash (Windows) converte "/subscriptions/..." em caminho de arquivo; desliga isso.
export MSYS_NO_PATHCONV=1

RESOURCE_GROUP="${RESOURCE_GROUP:-rg-meu-sistema-de-ia}"
LOCATION="${LOCATION:-brazilsouth}"
PLAN_NAME="${PLAN_NAME:-plan-meu-sistema-de-ia}"
SKU="${SKU:-F1}"                          # F1 = gratuito | B1 = básico (pago, sem limite de CPU diária)
APP_NAME="${APP_NAME:?Defina APP_NAME (nome global único, ex.: meu-sistema-de-ia-abc123)}"
RUNTIME="${RUNTIME:-NODE:24-lts}"
ENTRA_APP_NAME="${ENTRA_APP_NAME:-gh-actions-${APP_NAME}}"
GH_REPO="${GH_REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
GH_ENVIRONMENT="${GH_ENVIRONMENT:-production}"

echo "==> Assinatura: $(az account show --query name -o tsv)"
echo "==> Repositório GitHub: ${GH_REPO}"

echo "==> Resource group ${RESOURCE_GROUP} (${LOCATION})"
az group create -n "$RESOURCE_GROUP" -l "$LOCATION" -o none

echo "==> App Service Plan ${PLAN_NAME} (Linux, ${SKU})"
az appservice plan show -g "$RESOURCE_GROUP" -n "$PLAN_NAME" -o none 2>/dev/null \
  || az appservice plan create -g "$RESOURCE_GROUP" -n "$PLAN_NAME" --is-linux --sku "$SKU" -o none

echo "==> Web App ${APP_NAME} (${RUNTIME})"
az webapp show -g "$RESOURCE_GROUP" -n "$APP_NAME" -o none 2>/dev/null \
  || az webapp create -g "$RESOURCE_GROUP" -p "$PLAN_NAME" -n "$APP_NAME" --runtime "$RUNTIME" -o none

az webapp update -g "$RESOURCE_GROUP" -n "$APP_NAME" --https-only true -o none
az webapp config set -g "$RESOURCE_GROUP" -n "$APP_NAME" \
  --startup-file "npm start" --ftps-state Disabled --min-tls-version 1.2 -o none
# O pacote já chega pronto do GitHub Actions (com node_modules de produção):
# desliga o build do Oryx no servidor.
az webapp config appsettings set -g "$RESOURCE_GROUP" -n "$APP_NAME" -o none --settings \
  NODE_ENV=production \
  SCM_DO_BUILD_DURING_DEPLOYMENT=false

echo "==> Identidade do GitHub Actions no Entra ID (${ENTRA_APP_NAME})"
CLIENT_ID="$(az ad app list --display-name "$ENTRA_APP_NAME" --query '[0].appId' -o tsv)"
if [ -z "$CLIENT_ID" ]; then
  CLIENT_ID="$(az ad app create --display-name "$ENTRA_APP_NAME" --query appId -o tsv)"
fi
az ad sp show --id "$CLIENT_ID" -o none 2>/dev/null || az ad sp create --id "$CLIENT_ID" -o none

# O GitHub pode emitir o "sub" do token OIDC em dois formatos:
#   legado:     repo:<owner>/<repo>:environment:<env>
#   imutável:   repo:<owner>@<owner_id>/<repo>@<repo_id>:environment:<env>
# Registra os dois para funcionar em qualquer um.
GH_OWNER="${GH_REPO%%/*}"; GH_REPO_NAME="${GH_REPO#*/}"
GH_OWNER_ID="$(gh api "repos/${GH_REPO}" -q .owner.id)"
GH_REPO_ID="$(gh api "repos/${GH_REPO}" -q .id)"
add_federated_credential() {
  local name="$1" subject="$2"
  if ! az ad app federated-credential list --id "$CLIENT_ID" --query "[?subject=='${subject}'].name" -o tsv | grep -q .; then
    az ad app federated-credential create --id "$CLIENT_ID" -o none --parameters "{
      \"name\": \"${name}\",
      \"issuer\": \"https://token.actions.githubusercontent.com\",
      \"subject\": \"${subject}\",
      \"audiences\": [\"api://AzureADTokenExchange\"]
    }"
  fi
}
add_federated_credential "github-${GH_ENVIRONMENT}" \
  "repo:${GH_REPO}:environment:${GH_ENVIRONMENT}"
add_federated_credential "github-${GH_ENVIRONMENT}-ids" \
  "repo:${GH_OWNER}@${GH_OWNER_ID}/${GH_REPO_NAME}@${GH_REPO_ID}:environment:${GH_ENVIRONMENT}"

# Permissão mínima: Website Contributor apenas no Web App (não na assinatura inteira).
WEBAPP_ID="$(az webapp show -g "$RESOURCE_GROUP" -n "$APP_NAME" --query id -o tsv)"
if ! az role assignment list --assignee "$CLIENT_ID" --scope "$WEBAPP_ID" --role "Website Contributor" --query "[0].id" -o tsv | grep -q .; then
  az role assignment create --assignee "$CLIENT_ID" --role "Website Contributor" --scope "$WEBAPP_ID" -o none
fi

echo "==> Configurando secrets/variables no GitHub (${GH_REPO})"
gh api -X PUT "repos/${GH_REPO}/environments/${GH_ENVIRONMENT}" --silent
gh secret set AZURE_CLIENT_ID --repo "$GH_REPO" --body "$CLIENT_ID"
gh secret set AZURE_TENANT_ID --repo "$GH_REPO" --body "$(az account show --query tenantId -o tsv)"
gh secret set AZURE_SUBSCRIPTION_ID --repo "$GH_REPO" --body "$(az account show --query id -o tsv)"
gh variable set AZURE_WEBAPP_NAME --repo "$GH_REPO" --body "$APP_NAME"

cat <<EOF

Pronto. Próximos passos:
  1. (Opcional) Configure a chave do Gemini direto no App Service — nunca no GitHub:
       az webapp config appsettings set -g ${RESOURCE_GROUP} -n ${APP_NAME} --settings GEMINI_API_KEY=<sua-chave>
  2. Dispare o deploy: gh workflow run "CI/CD Azure App Service" --ref main
  3. URL: https://$(az webapp show -g "$RESOURCE_GROUP" -n "$APP_NAME" --query defaultHostName -o tsv)
EOF
