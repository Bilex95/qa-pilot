# Runs flow scripts against the PRODUCTION frontend build, the way CI does (docker-compose.yml plus docker-compose.ci.yml, the same
# COMPOSE_FILE as .github/actions/browser-stack). The dev server hides bugs the minified production CSS and JS show (I-27: the
# motion tokens print as ".15s" in production), so run this before every push that touches the frontend or a flow script.
#   & <repo>\scripts\prod-flows.ps1 check-appearance-flow check-shell-flow > <repo>\.gate\prod-flows.txt
# Pass script names (without .mjs); none runs the whole set. The baseline seed must be in the database. Afterwards stop the stack with
#   & <repo>\scripts\dc.ps1 down        (never -v) and the next normal `up` puts the dev frontend back.
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Only)

& (Join-Path $PSScriptRoot 'mem-floor.ps1')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath -Bound $PSBoundParameters; exit $LASTEXITCODE }

$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$wslRoot = '/mnt/' + $root.Substring(0, 1).ToLower() + ($root.Substring(2) -replace '\\', '/')
$env:COMPOSE_FILE = 'docker-compose.yml:docker-compose.ci.yml'
$env:WSLENV = if ($env:WSLENV) { "$($env:WSLENV):COMPOSE_FILE" } else { 'COMPOSE_FILE' }

# Build the production image first (minutes); with-wsl then brings the same stack up inside one held session
& wsl.exe -d $distro --cd $wslRoot -- sh scripts/dc.sh build frontend
if ($LASTEXITCODE -ne 0) { throw "The production frontend build failed (exit $LASTEXITCODE)" }
& (Join-Path $PSScriptRoot 'with-wsl.ps1') -Up (Join-Path $PSScriptRoot 'run-flows.ps1') @Only
exit $LASTEXITCODE
