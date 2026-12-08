#!/usr/bin/env sh
# Stops what a watched job left running on the Linux side (BL-086): the processes tagged with this job's id, then the running containers of
# THIS Compose project only. Containers are stopped, never removed, and no volume is touched. Other projects' containers are not listed.
#   sh scripts/mem-stop.sh <job id>
job="${1:-}"
[ -n "$job" ] || { echo "mem-stop: job id missing" >&2; exit 2; }
cd "$(dirname "$0")/.." || exit 1
for dir in /proc/[0-9]*; do
  pid="${dir#/proc/}"
  [ "$pid" != "$$" ] || continue
  if tr '\0' '\n' < "$dir/environ" 2>/dev/null | grep -qx "QAP_MEM_WATCH=$job"; then kill -KILL "$pid" 2>/dev/null; fi
done
project="${COMPOSE_PROJECT_NAME:-}"
if [ -z "$project" ] && [ -f .env ]; then project="$(grep -E '^COMPOSE_PROJECT_NAME=' .env | tail -n 1 | cut -d= -f2- | tr -d '\r')"; fi
project="${project:-qa-pilot}"
ids="$(docker ps -q --filter "label=com.docker.compose.project=$project")" || exit 1
[ -z "$ids" ] || docker stop -t 5 $ids >/dev/null || exit 1
exit 0
