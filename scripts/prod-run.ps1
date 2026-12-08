# Runs any Windows command against the PRODUCTION frontend build (same stack as prod-flows.ps1: docker-compose.yml plus
# docker-compose.ci.yml), in one held WSL session. Used for the before and after pair captures and other appearance checks.
#   & <repo>\scripts\prod-run.ps1 node <repo>\e2e\scripts\capture-i30-pairs.mjs --phase after
# Add -Build to rebuild the production image first. The baseline seed must be in the database. Afterwards
#   & <repo>\scripts\dc.ps1 down        (never -v)
param([switch]$Build, [Parameter(Mandatory = $true, ValueFromRemainingArguments = $true)][string[]]$Command)

& (Join-Path $PSScriptRoot 'mem-floor.ps1')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath -Bound $PSBoundParameters; exit $LASTEXITCODE }

$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$wslRoot = '/mnt/' + $root.Substring(0, 1).ToLower() + ($root.Substring(2) -replace '\\', '/')
$env:COMPOSE_FILE = 'docker-compose.yml:docker-compose.ci.yml'
$env:WSLENV = if ($env:WSLENV) { "$($env:WSLENV):COMPOSE_FILE" } else { 'COMPOSE_FILE' }
if ($Build) {
  & wsl.exe -d $distro --cd $wslRoot -- sh scripts/dc.sh build frontend
  if ($LASTEXITCODE -ne 0) { throw "The production frontend build failed (exit $LASTEXITCODE)" }
}
& (Join-Path $PSScriptRoot 'with-wsl.ps1') -Up @Command
exit $LASTEXITCODE
