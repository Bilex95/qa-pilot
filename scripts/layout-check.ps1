# The full responsive layout check, run the light way (CLAUDE.md, Part 3): let with-wsl.ps1 bring the containers up and run
# nothing else meanwhile. Screenshots go to e2e/parity/stage4/<Name>.
#   & <repo>\scripts\layout-check.ps1 -Name i11 > <repo>\.gate\layout-i11.txt 2>&1
# Add -Only 1440 to run a single viewport label while debugging. The exit code is the check's.
# The check runs against the PRODUCTION frontend build, like the CI layout jobs (D-155): no page is compiled on first visit, so the run
# needs far less memory. -Build rebuilds the production image first (needed after any change under frontend/). -Dev uses the dev server
# instead (hot reload; heavier, and it prints some CSS values differently).
param([Parameter(Mandatory = $true)][string]$Name, [string]$Only = '', [int]$Batch = 3, [switch]$Build, [switch]$Dev)

$root = Split-Path -Parent $PSScriptRoot
$shots = Join-Path $root "e2e\parity\stage4\$Name"
New-Item -ItemType Directory -Force $shots | Out-Null
# before anything heavy: run the rest under the watchdog (BL-086). WSL is never shut down here, other projects run in it (D-152)
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath -Bound $PSBoundParameters; exit $LASTEXITCODE }
$os = Get-CimInstance Win32_OperatingSystem
[Console]::Error.WriteLine(('layout-check: free memory {0:N1} GB of {1:N1} GB' -f ($os.FreePhysicalMemory / 1MB), ($os.TotalVisibleMemorySize / 1MB)))
$check = Join-Path $root 'e2e\scripts\check-app-layout.mjs'
$extra = @('--batch', "$Batch")  # widths per browser: the retry after a memory kill uses -Batch 1
if ($Only) { $extra += @('--only', $Only) }
$last = Join-Path $root '.gate\layout-last.txt'
New-Item -ItemType Directory -Force (Split-Path $last) | Out-Null
# The result file is UTF-8: Windows PowerShell 5.1 writes Tee-Object as UTF-16, which gate-marker.sh cannot grep (the run passed and no
# marker was written, 10 Dec 2026). Each line is printed and appended as UTF-8.
Set-Content -Path $last -Value '' -Encoding utf8
if ($Dev) {
    & (Join-Path $PSScriptRoot 'with-wsl.ps1') -Up node $check --shots $shots @extra 2>&1 | ForEach-Object { "$_"; Add-Content -Path $last -Value "$_" -Encoding utf8 }
}
else {
    $prod = @{ Build = [bool]$Build }
    & (Join-Path $PSScriptRoot 'prod-run.ps1') @prod node $check --shots $shots @extra 2>&1 | ForEach-Object { "$_"; Add-Content -Path $last -Value "$_" -Encoding utf8 }
}
$code = $LASTEXITCODE
# Gate marker (D-141): a run that passes writes .gate/markers/layout.marker (states checked, widths run); a failed run removes it
$gitBash = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) 'bin\bash.exe'
& $gitBash (Join-Path $PSScriptRoot 'gate-marker.sh') from-file layout "$code" ($last -replace '\\', '/') | Out-Host
exit $code
