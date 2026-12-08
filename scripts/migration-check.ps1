# Migration round trip on the development database: downgrade one step, upgrade to head, then `alembic check` (no drift).
# Use it inside with-wsl.ps1 so Docker stays up:
#   & <repo>\scripts\with-wsl.ps1 -Up <repo>\scripts\migration-check.ps1 0010
param([Parameter(Mandatory = $true)][string]$Previous)
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath -Bound $PSBoundParameters; exit $LASTEXITCODE }
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$drive = $root.Substring(0, 1).ToLower()
$dir = '/mnt/' + $drive + ($root.Substring(2) -replace '\\', '/')
foreach ($step in @(@('downgrade', $Previous), @('upgrade', 'head'), @('check'), @('current'))) {
    Write-Output ("alembic " + ($step -join ' '))
    wsl.exe -d $distro --cd $dir --exec docker compose exec -T backend alembic @step
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
