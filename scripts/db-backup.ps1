# Backup of the database and the upload volume from Windows (REQ-217). Runs scripts/db-backup.sh inside WSL.
# Usage: powershell -File scripts/with-wsl.ps1 -Up powershell -File scripts/db-backup.ps1 [folder]
param([string]$Folder = '')
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$wslRoot = '/mnt/' + $root.Substring(0, 1).ToLower() + ($root.Substring(2) -replace '\\', '/')
$argsList = @('-d', $distro, '--cd', $wslRoot, '--', 'sh', 'scripts/db-backup.sh')
if ($Folder) { $argsList += $Folder }
& wsl.exe @argsList
exit $LASTEXITCODE
