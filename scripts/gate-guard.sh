#!/usr/bin/env bash
# Gate marker check (D-141). Used by scripts/safe-push.sh (refuses a push) and scripts/gate-report.sh (prints the table).
#   gate-guard.sh check [base-ref]     exit 0 when every required marker is present, clean and current; otherwise lists each one and exits 1
#   gate-guard.sh report               prints check, status (pass with count, or not run) and commit; always exits 0
# There is no bypass: no flag and no environment variable changes the result. The working tree must also be clean at check time.
#   gate-guard.sh docs-only <commit>   exit 0 when only documentation changed since that commit (used by gate-marker.sh pending)
# One allowance, layout only (D-147): instead of a marker, the layout check may be recorded as PENDING CI with the deliberate command
# "gate-marker.sh pending layout" (same commit, clean tree and docs only rules). It is shown as pending, never as pass, a failed local
# layout run refuses it, and a pending file for any other check is refused. The issue is done only when scripts/ci-layout-status.sh passes.
#
# A marker is current when it names the HEAD commit and was written on a clean working tree. A marker of an EARLIER commit still counts when
# every file changed since is documentation only (docs/**/*.md, PROGRESS.md, design/review-*/**): no code, script, workflow or test changed.
# Required scope: pytest, newman, frontend, axe and conventions: any pass. layout: widths 390 and 1440 at least (a layout run always walks every
# screen and popup state in the script of that commit). flows: smoke-login plus the flow scripts of every area the push changes (map below),
# or the full set (scope "all").
set -u
cd "$(dirname "$0")/.." || exit 1
DIR=.gate/markers
CHECKS="pytest newman frontend layout axe flows conventions"
mode="${1:-check}"
head="$(git rev-parse HEAD 2>/dev/null)" || { echo "gate-guard: not a git repository"; exit 1; }

field() { sed -n "s/^$2=//p" "$1" 2>/dev/null | head -n 1; }

docs_only() { # $1 = marker commit; true when every file changed from it to HEAD is documentation
  git merge-base --is-ancestor "$1" HEAD 2>/dev/null || return 1
  files="$(git diff --name-only "$1" HEAD 2>/dev/null)" || return 1
  [ -n "$files" ] || return 0
  bad="$(printf '%s\n' "$files" | grep -Ev '^(docs/.*\.md|PROGRESS\.md|design/review-[^/]+/.*)$' || true)"
  [ -z "$bad" ]
}

# D-154: the NEWMAN marker alone may be carried forward when every file changed since it passed is under frontend/src/, under e2e/scripts/
# (owner approval 12 Dec 2026: Newman never calls e2e/scripts) or is documentation (the docs_only list). Anything else (frontend/package*.json,
# frontend config or Dockerfiles, backend/, postman/, scripts/, other e2e files such as package*.json and the Playwright config, compose files,
# workflows, migrations, seed data, any path that climbs out with ..) keeps it stale. Never applied to another check, never edits a marker;
# CI runs Newman on every push.
frontend_only() { # $1 = marker commit
  git merge-base --is-ancestor "$1" HEAD 2>/dev/null || return 1
  files="$(git diff --name-only "$1" HEAD 2>/dev/null)" || return 1
  [ -n "$files" ] || return 0
  bad="$(printf '%s\n' "$files" | grep -Ev '^(frontend/src/.*|e2e/scripts/.*|docs/.*\.md|PROGRESS\.md|design/review-[^/]+/.*)$' || true)"
  climbs="$(printf '%s\n' "$files" | grep -E '(^|/)\.\.(/|$)' || true)"
  [ -z "$bad" ] && [ -z "$climbs" ]
}

# flow scripts the push needs, from the files it changes (base = what origin already has)
required_flows() {
  base="${1:-}"
  changed=""
  if [ -n "$base" ] && git rev-parse --verify --quiet "$base^{commit}" >/dev/null; then changed="$(git diff --name-only "$base" HEAD 2>/dev/null)" || changed="?"
  else changed="?"; fi
  if [ "$changed" = "?" ]; then echo "all"; return; fi
  need="smoke-login"
  add() { need="$need $*"; }
  while IFS= read -r f; do
    case "$f" in
      e2e/scripts/smoke-login.mjs|e2e/scripts/check-signout.mjs|e2e/scripts/check-*-flow.mjs|e2e/scripts/check-journeys.mjs|e2e/scripts/check-keyboard.mjs|e2e/scripts/check-a11y-tree.mjs|e2e/scripts/check-link-encoding.mjs)
        n="${f#e2e/scripts/}"; add "${n%.mjs}" ;;
      frontend/src/modules/ai/*|backend/app/modules/ai/*) add check-ai-flow check-ask-flow check-ai-home-flow check-ai-settings-flow ;;
      frontend/src/modules/auth/*) add check-signout check-reset-flow ;;
      frontend/src/lib/session/*|frontend/src/lib/api/client.ts|backend/app/modules/auth/*) add check-signout check-session-tabs-flow ;;
      frontend/src/modules/board/*) add check-board-flow ;;
      frontend/src/modules/bugs/*|backend/app/modules/bugs/*) add check-bugs-flow check-bug-detail-flow ;;
      frontend/src/modules/dashboard/*|backend/app/modules/dashboard/*) add check-dashboard-flow ;;
      frontend/src/modules/members/*) add check-members-flow check-members-lifecycle-flow ;;
      frontend/src/modules/orgs/*|frontend/src/modules/settings/*|backend/app/modules/orgs/*) add check-settings-flow check-roles-flow check-members-lifecycle-flow ;;
      frontend/src/modules/projects/*|backend/app/modules/projects/*) add check-projects-flow ;;
      frontend/src/modules/releases/*|backend/app/modules/releases/*) add check-releases-flow ;;
      frontend/src/modules/testing/*|backend/app/modules/testing/*) add check-tests-flow check-runs-flow check-run-save-flow ;;
      frontend/src/modules/shell/*) add check-shell-flow check-appearance-flow ;;
      frontend/src/*) add check-shell-flow check-appearance-flow ;;
    esac
  done <<EOF
$changed
EOF
  printf '%s\n' $need | awk '!s[$0]++' | paste -sd, -
}

scope_has() { case ",$1," in *",$2,"*) return 0 ;; esac; return 1; }

current() { [ "$1" = "$head" ] || docs_only "$1"; } # a commit whose results still describe HEAD

if [ "$mode" = "docs-only" ]; then current "${2:-}"; exit $?; fi

layout_failed() { [ -f "$DIR/layout.failed" ] && current "$(field "$DIR/layout.failed" commit)"; }

if [ "$mode" = "report" ]; then
  printf '%-12s %-26s %s\n' "check" "status" "commit"
  for c in $CHECKS; do
    m="$DIR/$c.marker"
    if [ "$c" = "layout" ]; then
      if layout_failed; then printf '%-12s %-26s %s\n' "$c" "FAILED locally" "$(field "$DIR/layout.failed" commit | cut -c1-7)"; continue; fi
      if [ -f "$DIR/layout.pending" ]; then
        cm="$(field "$DIR/layout.pending" commit)"; st="PENDING CI (not run locally)"
        current "$cm" || st="$st, stale"
        printf '%-12s %-26s %s\n' "$c" "$st" "${cm:0:7}"; continue
      fi
    fi
    if [ ! -f "$m" ]; then printf '%-12s %-26s %s\n' "$c" "not run" "-"; continue; fi
    cm="$(field "$m" commit)"; n="$(field "$m" count)"; d="$(field "$m" dirty)"; st="pass ($n)"
    [ "$d" = "0" ] || st="not clean ($n, dirty tree)"
    if [ "$c" = "newman" ]; then if [ "$(field "$m" reseed)" = "ran" ]; then st="$st, reseed ran"; else st="$st, NO RESEED"; fi; fi
    if [ "$cm" != "$head" ]; then
      if [ "$c" = "newman" ] && ! docs_only "$cm" && frontend_only "$cm"; then st="$st, Newman carried forward from ${cm:0:7}"; else st="$st, not HEAD"; fi
    fi
    printf '%-12s %-26s %s\n' "$c" "$st" "${cm:0:7}"
  done
  exit 0
fi

[ "$mode" = "check" ] || { echo "usage: gate-guard.sh check [base-ref] | report | docs-only <commit>"; exit 2; }
base="${2:-}"
problems=""
carried=""
add_problem() { problems="$problems  - $*
"; }
need_flows="$(required_flows "$base")"
# the tree must be clean now too: a file edited, or a tracked file rewritten by a check, after the markers were written would make them
# describe something other than what is pushed (gitignored paths such as .gate/ do not count)
dirty_now="$(git status --porcelain --untracked-files=normal 2>/dev/null | head -n 15)"
if [ -n "$dirty_now" ]; then
  add_problem "working tree: NOT CLEAN (commit or revert these first; the gates must describe exactly what is pushed):"
  problems="$problems$(printf '%s\n' "$dirty_now" | sed 's/^/        /')
"
fi
pending_layout=0
for p in "$DIR"/*.pending; do
  [ -e "$p" ] || continue
  [ "$p" = "$DIR/layout.pending" ] || add_problem "$(basename "$p"): REFUSED (only the layout check may be pending CI; delete the file and run the check)"
done
for c in $CHECKS; do
  m="$DIR/$c.marker"
  if [ "$c" = "layout" ]; then
    if layout_failed; then add_problem "$c: FAILED locally (a failed layout run can be neither pushed nor marked pending; fix it first)"; continue; fi
    p="$DIR/layout.pending"
    if [ -f "$p" ]; then
      if [ "$(field "$p" check)" != "layout" ]; then add_problem "$c: INVALID pending record (names another check)"
      elif [ "$(field "$p" dirty)" != "0" ]; then add_problem "$c: NOT CLEAN pending record"
      elif ! current "$(field "$p" commit)"; then add_problem "$c: STALE pending record (code changed since; record it again)"
      else pending_layout=1; fi
      continue
    fi
  fi
  if [ ! -f "$m" ]; then add_problem "$c: MISSING (no pass recorded; run the check and let it pass)"; continue; fi
  cm="$(field "$m" commit)"; n="$(field "$m" count)"; d="$(field "$m" dirty)"; sc="$(field "$m" scope)"
  if [ "$(field "$m" check)" != "$c" ]; then add_problem "$c: INVALID marker (names another check)"; continue; fi
  case "$n" in ''|*[!0-9]*|0) add_problem "$c: INVALID marker (pass count '$n')"; continue ;; esac
  if [ "$d" != "0" ]; then add_problem "$c: NOT CLEAN (written with uncommitted changes; commit first, then run the check again)"; continue; fi
  if [ "$cm" != "$head" ]; then
    if docs_only "$cm"; then :
    elif [ "$c" = "newman" ] && frontend_only "$cm"; then carried="Newman carried forward from ${cm:0:7}"
    else add_problem "$c: STALE (passed at ${cm:0:7}, HEAD is ${head:0:7}, and code changed since; run it again)"; continue; fi
  fi
  case "$c" in
    newman)
      [ "$(field "$m" reseed)" = "ran" ] || add_problem "$c: NO RESEED (the marker lacks reseed=ran: the baseline reseed of D-140 did not run in that Newman run; run scripts/newman.ps1 again)" ;;
    layout)
      w="${sc#widths=}"
      scope_has "$w" 390 && scope_has "$w" 1440 || add_problem "$c: SCOPE too small (widths '$w', need at least 390 and 1440)" ;;
    flows)
      if [ "$sc" != "all" ] && ! scope_has "$sc" all && [ "$need_flows" != "all" ]; then
        miss=""
        for f in $(printf '%s' "$need_flows" | tr ',' ' '); do scope_has "$sc" "$f" || miss="$miss $f"; done
        [ -z "$miss" ] || add_problem "$c: SCOPE too small (flows run: $sc; also needed for this push:$miss)"
      elif [ "$sc" != "all" ] && ! scope_has "$sc" all; then add_problem "$c: SCOPE too small (changed files unknown, the full set is required)"; fi ;;
  esac
done
if [ -n "$problems" ]; then
  echo "GATES NOT MET at HEAD ${head:0:7}:"
  printf '%s' "$problems"
  echo "Every check must pass on the committed tree (markers in .gate/markers, written only by the scripts that run the checks). No override exists."
  exit 1
fi
[ -z "$carried" ] || echo "note $carried (D-154: only frontend/src and documentation changed since; CI still runs Newman on this push)"
total="$(echo $CHECKS | wc -w | tr -d ' ')"
if [ "$pending_layout" = "1" ]; then
  echo "ok   gate markers: $(( total - 1 )) of $total present, clean and current at ${head:0:7}"
  echo "layout: PENDING CI (not run locally). Not done until bash scripts/ci-layout-status.sh ${head:0:7} passes (D-147)."
else
  echo "ok   gate markers: all $total present, clean and current at ${head:0:7}"
fi
exit 0
