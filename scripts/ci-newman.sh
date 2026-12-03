#!/usr/bin/env sh
# The ONE way Newman runs, for CI and for the local gate (D-133). Needs the stack up and the baseline seed.
#   CI (the newman job):      NEWMAN_RUNNER=host sh scripts/ci-newman.sh      (Node on the runner, backend on localhost:8000)
#   Local (scripts/newman.sh): sh scripts/ci-newman.sh                          (Newman in a throwaway container on the Compose network)
# The backend is put on the test overlay first (docker-compose.test.yml: mock AI provider, QAP_TEST_MODE, no keys), in both places, and is
# restored afterwards. The collection, the pinned Newman version and its arguments are written here and nowhere else.
# It reseeds the baseline with --reset --yes before the run (D-140), so the database is the same in CI and locally.
# The password comes from SEED_USER_PASSWORD (or .env) and is never printed. The exit code is Newman's.
set -u
cd "$(dirname "$0")/.."
PW="${SEED_USER_PASSWORD:-}"
if [ -z "$PW" ] && [ -f .env ]; then
  PW="$(grep -E '^SEED_USER_PASSWORD=' .env | tail -n 1 | cut -d= -f2- | tr -d '\r')"
fi
if [ -z "$PW" ]; then
  echo "SEED_USER_PASSWORD is missing: set it in .env or the environment" >&2
  exit 2
fi
export PW

restore() {
  trap - EXIT INT TERM
  sh scripts/ai-mock.sh off >/dev/null 2>&1 || echo "WARNING: could not restore the backend; run: docker compose up -d --wait backend" >&2
}
trap restore EXIT
trap 'exit 130' INT TERM

sh scripts/ai-mock.sh on || exit 1
# Always start from a clean baseline (D-140): leftovers such as ai_usage rows of killed flow runs must not change the counts Newman checks.
mkdir -p .gate
docker compose exec -T backend python -m app.seed --scenario baseline --reset --yes > .gate/reseed-last.txt 2>&1 \
  || { cat .gate/reseed-last.txt; echo "baseline reseed failed" >&2; exit 1; }
# The output is kept in .gate/newman-last.txt for the gate marker (D-141): a run with no failed request and no failed assertion writes
# .gate/markers/newman.marker through scripts/gate-marker.sh; any other result removes it.
mkdir -p .gate
rm -f .gate/newman-code
{
  cat .gate/reseed-last.txt
  echo "BASELINE RESEED: ran (app.seed --scenario baseline --reset --yes)"
  if [ "${NEWMAN_RUNNER:-docker}" = "host" ]; then
    npx --yes newman@6.2.3 run postman/qa-pilot.postman_collection.json -e postman/local.postman_environment.json --working-dir postman \
      --env-var "password=$PW" --reporters cli --color off
  else
    docker compose run --rm --no-deps --no-TTY -e PW -v "$PWD/postman:/postman:ro" --entrypoint sh frontend -c \
      'npx --yes newman@6.2.3 run /postman/qa-pilot.postman_collection.json -e /postman/local.postman_environment.json --working-dir /postman --env-var "baseUrl=http://backend:8000" --env-var "password=$PW" --reporters cli --color off'
  fi
  echo $? > .gate/newman-code
} 2>&1 | tee .gate/newman-last.txt
code="$(cat .gate/newman-code 2>/dev/null || echo 1)"
bash scripts/gate-marker.sh from-file newman "$code" .gate/newman-last.txt
exit "$code"
