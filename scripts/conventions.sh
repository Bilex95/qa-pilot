#!/usr/bin/env bash
# Run the conventions guard and its tests inside the backend container, where the backend requirements are installed, so the guard
# reads the real FastAPI routes (D-125). Needs the stack up. Windows side: scripts/with-wsl.ps1 -Up bash scripts/conventions.sh
cd "$(dirname "$0")/.." || exit 1
mkdir -p .gate
docker compose exec -T backend rm -rf /tmp/qp
docker compose exec -T backend mkdir -p /tmp/qp/frontend/src/lib/api /tmp/qp/docs /tmp/qp/postman
docker compose cp scripts backend:/tmp/qp/scripts || exit 1
docker compose cp docs/requirements backend:/tmp/qp/docs/requirements || exit 1
docker compose cp frontend/openapi.json backend:/tmp/qp/frontend/openapi.json || exit 1
docker compose cp frontend/src/lib/api/schema.d.ts backend:/tmp/qp/frontend/src/lib/api/schema.d.ts || exit 1
docker compose cp postman/qa-pilot.postman_collection.json backend:/tmp/qp/postman/qa-pilot.postman_collection.json || exit 1
docker compose exec -T backend ln -sfn /app /tmp/qp/backend
docker compose exec -T backend python -m unittest discover /tmp/qp/scripts/tests -p test_check_conventions.py > .gate/conventions-tests.txt 2>&1
tests=$?
tail -4 .gate/conventions-tests.txt
docker compose exec -T backend python /tmp/qp/scripts/check_conventions.py > .gate/conventions.txt 2>&1
guard=$?
head -40 .gate/conventions.txt
docker compose exec -T backend rm -rf /tmp/qp
# Gate marker (D-141): the guard and its tests both passed -> .gate/markers/conventions.marker (count = endpoints checked); else removed
code=0
if [ "$tests" -ne 0 ] || [ "$guard" -ne 0 ]; then code=1; fi
bash scripts/gate-marker.sh from-file conventions "$code" .gate/conventions.txt
exit "$code"
