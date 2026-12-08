# Runs scripts/conventions.sh in WSL (the conventions guard and its tests against the real routes, D-125). Use it inside with-wsl.ps1:
#   & scripts\with-wsl.ps1 -Up scripts\conventions.ps1
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath; exit $LASTEXITCODE }
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$drive = $root.Substring(0, 1).ToLower()
$script = '/mnt/' + $drive + ($root.Substring(2) -replace '\\', '/') + '/scripts/conventions.sh'
wsl.exe -d $distro --exec bash $script
exit $LASTEXITCODE
