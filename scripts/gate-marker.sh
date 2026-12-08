#!/usr/bin/env bash
# Gate markers (D-141): a check that PASSES leaves a small file in .gate/markers/ (gitignored, never committed). scripts/safe-push.sh refuses
# to push unless every required marker exists, is clean and belongs to the commit being pushed. The one writer is this script, called by the
# scripts that really run the check (ci-pytest.sh, ci-newman.sh, ci-flows.sh, frontend-gate.ps1, layout-check.ps1, conventions.sh), so
# the local gate and CI run the same code. A failing or partial run writes no marker and removes the old one.
#
#   gate-marker.sh write <check> <count> [scope]           write the marker (count must be a number above 0, else the marker is removed)
#   gate-marker.sh from-file <check> <exit code> <file> [scope]
#                                                           exit code not 0 removes the marker; 0 reads the pass count from the check's own
#                                                           output file (a summary that shows a failure also removes it)
#   gate-marker.sh clear <check>                           remove the marker
#   gate-marker.sh pending layout                          layout only (D-147): record by hand that layout is left to CI. Needs a clean
#                                                           tree; refused after a failed local layout run; no script calls it
# newman also needs the line "BASELINE RESEED: ran" in its output and then records reseed=ran (the guard refuses a newman marker without it).
# Checks: pytest newman frontend layout axe flows conventions.
# Marker lines: commit (full HEAD hash), check, count, scope, utc, dirty (1 when the working tree has uncommitted or untracked changes: such
# a marker never satisfies the guard). The flows marker merges with an earlier clean marker of the same commit, so several runs add up.
set -u
cd "$(dirname "$0")/.." || exit 1
CHECKS="pytest newman frontend layout axe flows conventions"
cmd="${1:-}"; check="${2:-}"
case " $CHECKS " in *" $check "*) ;; *) echo "gate-marker: unknown check '$check' (one of: $CHECKS)" >&2; exit 2 ;; esac
dir=.gate/markers
file="$dir/$check.marker"

clear_marker() { rm -f "$file"; }
first_number() { sed -E 's/[^0-9]+/ /g' | awk '{print $1+0}'; }

# the last line of a file that matches a pattern, as a number list
write_marker() {
  count="$1"; scope="$2"
  case "$count" in ''|*[!0-9]*) echo "gate-marker: $check: no pass count, marker removed" >&2; clear_marker; return 1 ;; esac
  if [ "$count" -le 0 ]; then echo "gate-marker: $check: pass count is 0, marker removed" >&2; clear_marker; return 1; fi
  # D-149: a browser check only counts when it ran with the packages the lock file pins, the ones CI installs
  case "$check" in
    layout|axe|flows)
      if [ -f e2e/package.json ] || [ -f e2e/package-lock.json ]; then
        if ! node scripts/check-e2e-deps.mjs >&2; then echo "gate-marker: $check: e2e dependencies differ from the lock file, marker removed" >&2; clear_marker; return 1; fi
      fi ;;
  esac
  commit="$(git rev-parse HEAD)" || { clear_marker; return 1; }
  dirty=0
  if [ -n "$(git status --porcelain --untracked-files=normal 2>/dev/null)" ]; then dirty=1; fi
  if [ "$check" = "flows" ] && [ -f "$file" ]; then
    old_commit="$(sed -n 's/^commit=//p' "$file")"; old_dirty="$(sed -n 's/^dirty=//p' "$file")"; old_scope="$(sed -n 's/^scope=//p' "$file")"
    if [ "$old_commit" = "$commit" ] && [ "$old_dirty" = "0" ] && [ "$dirty" = "0" ]; then
      scope="$(printf '%s,%s' "$old_scope" "$scope" | tr ',' '\n' | awk 'NF && !seen[$0]++' | paste -sd, -)"
      case ",$scope," in *,all,*) scope="all" ;; esac
      if [ "$scope" = "all" ]; then count="$(( count > 22 ? count : 22 ))"; else count="$(printf '%s' "$scope" | tr ',' '\n' | awk 'NF' | wc -l | tr -d ' ')"; fi
    fi
  fi
  mkdir -p "$dir"
  # a real layout pass replaces a pending or failed record
  [ "$check" != "layout" ] || rm -f "$dir/layout.pending" "$dir/layout.failed"
  tmp="$file.tmp.$$"
  {
    echo "commit=$commit"
    echo "check=$check"
    echo "count=$count"
    echo "scope=$scope"
    echo "utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "dirty=$dirty"
    # newman only: the baseline reseed of D-140 ran in this very run (its line is in the output the marker was read from)
    [ -z "${RESEED:-}" ] || echo "reseed=$RESEED"
  } > "$tmp" && mv "$tmp" "$file"
  if [ "$dirty" = "1" ]; then echo "gate-marker: $check passed ($count) but the working tree has uncommitted changes: the marker will not satisfy the push guard" >&2
  else echo "gate-marker: $check passed ($count) at ${commit:0:7}"; fi
}

# a layout run that did not pass: remember it for this commit, so it can never become "pending CI" (D-147)
layout_failure() {
  mkdir -p "$dir"
  rm -f "$dir/layout.pending"
  printf 'commit=%s\ncheck=layout\n' "$(git rev-parse HEAD)" > "$dir/layout.failed"
}

record_pending() {
  [ "$check" = "layout" ] || { echo "gate-marker: only the layout check may be pending CI, '$check' is refused" >&2; return 1; }
  if [ -n "$(git status --porcelain --untracked-files=normal 2>/dev/null)" ]; then echo "gate-marker: working tree not clean, no pending record" >&2; return 1; fi
  if [ -f "$dir/layout.failed" ] && bash scripts/gate-guard.sh docs-only "$(sed -n 's/^commit=//p' "$dir/layout.failed")"; then
    echo "gate-marker: the local layout run FAILED for this code, it cannot be marked pending; fix it first" >&2; return 1
  fi
  mkdir -p "$dir"
  clear_marker
  commit="$(git rev-parse HEAD)" || return 1
  printf 'commit=%s\ncheck=layout\nutc=%s\ndirty=0\n' "$commit" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$dir/layout.pending"
  echo "gate-marker: layout: PENDING CI (not run locally) at ${commit:0:7}"
}

case "$cmd" in
  clear) clear_marker ;;
  pending) record_pending || exit 1 ;;
  write) write_marker "${3:-}" "${4:-}" ;;
  from-file)
    code="${3:-1}"; out="${4:-}"; scope="${5:-}"
    if [ "$check" = "layout" ] && { [ "$code" != "0" ] || [ ! -f "$out" ] || ! grep -q '^PASS:' "$out"; }; then layout_failure; fi
    if [ "$code" != "0" ] || [ ! -f "$out" ]; then clear_marker; echo "gate-marker: $check did not pass, no marker"; exit 0; fi
    case "$check" in
      pytest)
        if grep -Eq '(^|[ ,])[0-9]+ (failed|error)' "$out"; then clear_marker; echo "gate-marker: pytest summary shows failures, no marker"; exit 0; fi
        n="$(grep -Eo '[0-9]+ passed' "$out" | tail -n 1 | first_number)"
        write_marker "$n" "${scope:-full suite}" ;;
      newman)
        req="$(grep -E '^[^a-zA-Z]*requests' "$out" | tail -n 1 | sed -E 's/[^0-9]+/ /g')"
        asr="$(grep -E '^[^a-zA-Z]*assertions' "$out" | tail -n 1 | sed -E 's/[^0-9]+/ /g')"
        rn="$(echo "$req" | awk '{print $1+0}')"; rf="$(echo "$req" | awk '{print $2+0}')"
        an="$(echo "$asr" | awk '{print $1+0}')"; af="$(echo "$asr" | awk '{print $2+0}')"
        if [ "${rf:-1}" != "0" ] || [ "${af:-1}" != "0" ]; then clear_marker; echo "gate-marker: newman reports failures, no marker"; exit 0; fi
        # D-140: the marker says the baseline reseed ran in this run; without its line in the output there is no marker
        if ! grep -q '^BASELINE RESEED: ran' "$out"; then clear_marker; echo "gate-marker: newman output has no 'BASELINE RESEED: ran' line, no marker"; exit 0; fi
        RESEED=ran write_marker "$rn" "${scope:-requests, $an assertions}" ;;
      layout)
        if ! grep -q '^PASS:' "$out"; then clear_marker; echo "gate-marker: layout output has no PASS line, no marker"; exit 0; fi
        line="$(grep -E '^Checked [0-9]+ screen and popup states at ' "$out" | tail -n 1)"
        n="$(echo "$line" | first_number)"
        w="$(echo "$line" | sed -E 's/.* at //' | tr -d ' ')"
        write_marker "$n" "${scope:-widths=$w}" ;;
      axe)
        if ! grep -q '^PASS: no axe violations' "$out"; then clear_marker; echo "gate-marker: axe output has no PASS line, no marker"; exit 0; fi
        n="$(grep -Eo 'in [0-9]+ scans' "$out" | tail -n 1 | first_number)"
        write_marker "$n" "${scope:-every screen at 1440 and 390, light and dark}" ;;
      conventions)
        if ! grep -q '^PASS:' "$out"; then clear_marker; echo "gate-marker: conventions output has no PASS line, no marker"; exit 0; fi
        n="$(grep -E '^checked [0-9]+' "$out" | head -n 1 | first_number)"
        write_marker "$n" "${scope:-guard and its tests}" ;;
      *) echo "gate-marker: $check has no output reader, use write" >&2; exit 2 ;;
    esac ;;
  *) echo "usage: gate-marker.sh write|from-file|clear <check> ..." >&2; exit 2 ;;
esac
exit 0
