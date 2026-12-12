# Runs pytest on some paths inside the running backend container (quick loop while building; the gate is py-checks.ps1). Use inside with-wsl.ps1:
#   powershell -File scripts/with-wsl.ps1 -Up powershell -File scripts/pytest-some.ps1 app/modules/bugs/tests/test_workflow_rules.py
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Paths)
$root = Split-Path -Parent $PSScriptRoot
$distro = if ($env:QAP_WSL_DISTRO) { $env:QAP_WSL_DISTRO } else { 'Ubuntu' }
$drive = $root.Substring(0, 1).ToLower()
$dir = '/mnt/' + $drive + ($root.Substring(2) -replace '\\', '/')
wsl.exe -d $distro --cd $dir --exec docker compose exec -T backend pytest -q -x -p no:cacheprovider @Paths
exit $LASTEXITCODE
