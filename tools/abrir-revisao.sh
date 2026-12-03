#!/usr/bin/env bash
# Abre, ou atualiza, a PR de revisão de uma atualização automática (Agrofit, EPPO).
#
# Uso: tools/abrir-revisao.sh <branch> <título> <corpo.md> <mensagem do commit> <arquivo>...
#
# Por que este script existe (auditoria 01/12/2026, M1):
#  - Cada execução criava uma branch nova (automation/agrofit-<id>) e SÓ DEPOIS
#    tentava abrir a PR. Com o GitHub recusando a PR, sobrava uma branch por
#    semana e o catálogo não mudava. Agora a branch é fixa e reescrita a cada
#    execução: no máximo uma, sempre com o dado mais novo.
#  - Uma PR já aberta é atualizada, em vez de ficar parada com o dado velho.
#  - Se o GitHub recusar a PR, o resumo da execução traz o link para abrir à mão
#    e diz qual chave ligar, em vez de só um erro em inglês no log.
#  - PR aberta pelo token do Actions não dispara o CI. Se o main exigir o check
#    "conferir", ela ficaria travada; por isso a conferência é pedida aqui.
set -euo pipefail

branch="$1"; titulo="$2"; corpo="$3"; mensagem="$4"; shift 4
resumo="${GITHUB_STEP_SUMMARY:-/dev/null}"

if git diff --quiet -- "$@"; then
  echo "Nada mudou: nenhuma revisão a abrir."
  exit 0
fi

git switch -q -C "$branch"
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -- "$@"
git commit -q -m "$mensagem"
git push -q --force origin "HEAD:refs/heads/$branch"

aberta="$(gh pr list --head "$branch" --state open --json number --jq length)"
if [ "$aberta" = "0" ]; then
  if ! gh pr create --title "$titulo" --body-file "$corpo" --head "$branch" --base main; then
    link="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-}/compare/main...${branch}?expand=1"
    {
      echo "### Os dados mudaram, mas o GitHub não deixou o Actions abrir a PR"
      echo
      echo "A branch \`$branch\` já tem a atualização. Abra a revisão por este link: $link"
      echo
      echo "Para não se repetir: Settings → Actions → General → Workflow permissions →"
      echo "marcar **Allow GitHub Actions to create and approve pull requests** e salvar."
    } >> "$resumo"
    echo "::error::O GitHub recusou abrir a PR. Abra por $link e ligue 'Allow GitHub Actions to create and approve pull requests' em Settings > Actions > General."
    exit 1
  fi
else
  echo "A PR aberta de $branch foi atualizada com os dados de hoje."
fi

if ! gh workflow run conferir-integracoes.yml --ref "$branch"; then
  echo "::warning::Não consegui pedir a conferência. Rode 'Conferir Agracta e permissões' na branch $branch."
fi
