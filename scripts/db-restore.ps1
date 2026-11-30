# Restore from Windows (REQ-217). Runs scripts/db-restore.sh inside WSL. Default target is a new database <name>_restore.
# Usage: powershell -File scripts/with-wsl.ps1 -Up powershell -File scripts/db-restore.ps1 <folder> [--database NAME] [--yes]
param([Parameter(Mandatory = $true, ValueFromRemainingArguments = $true)][string[]]$Rest)
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$wslRoot = '/mnt/' + $root.Substring(0, 1).ToLower() + ($root.Substring(2) -replace '\\', '/')
& wsl.exe -d $distro --cd $wslRoot -- sh scripts/db-restore.sh @Rest
exit $LASTEXITCODE
