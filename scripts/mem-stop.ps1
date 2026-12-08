# The Linux side of a watchdog stop (BL-086): runs scripts/mem-stop.sh where Docker is (in WSL on the build machine). Called by mem-monitor.ps1.
param([Parameter(Mandatory = $true)][string]$JobId)
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$wslRoot = '/mnt/' + $root.Substring(0, 1).ToLower() + ($root.Substring(2) -replace '\\', '/')
if (Get-Command docker -ErrorAction SilentlyContinue) { & sh (Join-Path $root 'scripts/mem-stop.sh') $JobId; return }
& wsl.exe -d $distro --cd $wslRoot -- sh scripts/mem-stop.sh $JobId
if ($LASTEXITCODE -ne 0) { throw "mem-stop.sh exit $LASTEXITCODE" }
