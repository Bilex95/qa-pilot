# Backup and restore proof from Windows (REQ-217): dump, restore into an empty database, compare row counts.
# Needs the stack up and the baseline seed. Usage: powershell -File scripts/with-wsl.ps1 -Up powershell -File scripts/backup-restore-test.ps1
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath; exit $LASTEXITCODE }
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$wslRoot = '/mnt/' + $root.Substring(0, 1).ToLower() + ($root.Substring(2) -replace '\\', '/')
& wsl.exe -d $distro --cd $wslRoot -- sh scripts/backup-restore-test.sh
exit $LASTEXITCODE
