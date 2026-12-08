#!/usr/bin/env bash
# Proof for a "layout: PENDING CI" push (D-147): prints every Layout job of the CI run of one commit and exits 0 only when that run exists
# for exactly that commit and all 8 layout jobs of .github/workflows/ci.yml succeeded. Checks once, never waits.
#   bash scripts/ci-layout-status.sh [commit]      (default HEAD)
set -u
cd "$(dirname "$0")/.." || exit 1
EXPECTED=8
sha="$(git rev-parse --verify --quiet "${1:-HEAD}^{commit}")" || { echo "FAIL: unknown commit '${1:-HEAD}'"; exit 1; }
run="$(gh run list --workflow CI --commit "$sha" --limit 1 --json databaseId,headSha --jq '.[] | "\(.databaseId) \(.headSha)"')" || { echo "FAIL: gh run list failed"; exit 1; }
id="${run%% *}"
[ -n "$id" ] && [ "${run#* }" = "$sha" ] || { echo "FAIL: no CI run for commit ${sha:0:7}"; exit 1; }
jobs="$(gh run view "$id" --json jobs --jq '.jobs[] | select(.name | startswith("Layout (")) | "\(if .conclusion == "" then .status else .conclusion end)\t\(.name)"')" || { echo "FAIL: gh run view $id failed"; exit 1; }
echo "CI run $id for ${sha:0:7}"
printf '%s\n' "$jobs" | tr -d '\r'
total="$(printf '%s\n' "$jobs" | grep -c 'Layout (')"
green="$(printf '%s\n' "$jobs" | tr -d '\r' | grep -c "^success$(printf '\t')Layout (")"
if [ "$total" -eq "$EXPECTED" ] && [ "$green" -eq "$EXPECTED" ]; then echo "PASS: $green of $EXPECTED layout jobs succeeded"; exit 0; fi
echo "FAIL: $green of $EXPECTED layout jobs succeeded ($total listed)"
exit 1
