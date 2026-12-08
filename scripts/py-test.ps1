# Runs pytest on chosen paths inside the backend container, on the mock AI provider (D-086). Use inside with-wsl.ps1 so Docker stays up:
#   & <repo>\scripts\with-wsl.ps1 -Up <repo>\scripts\py-test.ps1 app/modules/system app/core/tests/test_structured_logs.py
# Output goes to the console; redirect it to .gate\<name>.txt and Grep the FAILED and summary lines.
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath -ArgList $args; exit $LASTEXITCODE }
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$drive = $root.Substring(0, 1).ToLower()
$script = '/mnt/' + $drive + ($root.Substring(2) -replace '\\', '/') + '/scripts/py-test.sh'
wsl.exe -d $distro --exec bash $script @args
exit $LASTEXITCODE
