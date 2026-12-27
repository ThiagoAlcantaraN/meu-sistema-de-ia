#!/usr/bin/env bash
# Decide se os evals precisam rodar: escreve rag=true|false em $GITHUB_OUTPUT.
#
# Compara com o último commit cuja execução terminou bem, e não com o commit
# anterior: se os evals reprovarem uma mudança, o push seguinte (mesmo que só
# mexa em texto) ainda a inclui na comparação e não passa por fora da barreira.
set -euo pipefail

# O que muda a resposta da pipeline.
RAG_PATHS='^(server/(rag|ai)/|server/config\.ts|db/migrations/|src/modules/rag/(engine|data)/|src/shared/(rbac|guardrails)/|evals/|scripts/eval-gate\.ts)'

decide() { echo "rag=$1" >>"$GITHUB_OUTPUT"; echo "$2"; exit 0; }

[ "$EVENT" = workflow_dispatch ] && decide true 'Execução manual: os evals rodam.'

if [ "$EVENT" = pull_request ]; then
  base=$BASE_SHA
else
  base=$(gh run list --workflow "$WORKFLOW" --branch main --status success --limit 1 --json headSha --jq '.[0].headSha // ""')
fi
if [ -z "$base" ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  decide true 'Sem uma versão aprovada para comparar: os evals rodam.'
fi

changed=$(git diff --name-only "$base" HEAD | grep -E "$RAG_PATHS" || true)
[ -z "$changed" ] && decide false "Nada do RAG mudou desde ${base:0:7}: os evals não rodam."
echo "$changed"
decide true "O RAG mudou desde ${base:0:7}: os evals rodam."
