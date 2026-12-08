#!/usr/bin/env sh
# Step 1 of scripts/api-types.sh alone: export OpenAPI from the running backend container to frontend/openapi.json.
# Used while the frontend container is unhealthy: generate the types afterwards on the host with
#   cd frontend && npx openapi-typescript openapi.json -o src/lib/api/schema.d.ts
# Run in WSL from any folder: powershell -File scripts/with-wsl.ps1 wsl.exe --exec sh <repo>/scripts/openapi-export.sh
set -eu
cd "$(dirname "$0")/.."
docker compose exec -T backend python -m app.openapi_export > frontend/openapi.json
echo "OpenAPI exported to frontend/openapi.json"
