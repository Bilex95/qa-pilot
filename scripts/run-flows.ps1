# Runs the login smoke, the sign out check and every screen flow of the CI job one after the other, and prints one line per script.
# A failing script does not stop the others. Use it inside with-wsl.ps1 with the baseline seeded:
#   & <repo>\scripts\with-wsl.ps1 -Up <repo>\scripts\run-flows.ps1 > <repo>\.gate\flows-all.txt
# Pass script names (without .mjs) to run only those.
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Only)

if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath -Bound $PSBoundParameters; exit $LASTEXITCODE }
$root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $root 'e2e')
# The backend runs on the mock AI provider for the whole run and is restored afterwards, .env untouched (D-086).
. (Join-Path $PSScriptRoot 'ai-mock.ps1')
Enter-AiMock
try {
$all =@('smoke-login', 'check-signout', 'check-session-tabs-flow', 'check-bugs-flow', 'check-tests-flow', 'check-board-flow', 'check-bug-detail-flow',
  'check-projects-flow', 'check-ai-flow', 'check-ask-flow', 'check-ai-home-flow', 'check-ai-settings-flow','check-runs-flow', 'check-run-save-flow', 'check-releases-flow', 'check-dashboard-flow', 'check-settings-flow', 'check-roles-flow', 'check-members-flow', 'check-members-lifecycle-flow', 'check-reset-flow', 'check-app-axe', 'check-journeys', 'check-keyboard', 'check-a11y-tree', 'check-link-encoding', 'check-appearance-flow', 'check-shell-flow')
# @() keeps a single name an array: an if-expression unrolls it to a string and splatting a string passes its characters
$names = @(if ($Only -and $Only.Count) { $Only } else { $all })
$failed = @()
# The dev server compiles a route on its first visit (minutes when the cache was cleared): visit each route once before the checks
foreach ($p in @('/login', '/register', '/o/lumen/dashboard', '/o/lumen/projects', '/o/lumen/projects/WEB', '/o/lumen/bugs', '/o/lumen/bugs/new', '/o/lumen/bugs/WEB-1', '/o/lumen/board', '/o/lumen/tests',
    '/o/lumen/tests/cases/new', '/o/lumen/runs', '/o/lumen/runs/R-1', '/o/lumen/releases', '/o/lumen/releases/00000000-0000-4000-8000-000000000000',
    '/o/lumen/reports', '/o/lumen/settings', '/o/lumen/members', '/o/lumen/ai', '/o/lumen/settings/ai', '/o/lumen/ai-usage')) {
  $webPort = if ($env:QAP_FRONTEND_PORT -match '^\d+$') { $env:QAP_FRONTEND_PORT } else { '3001' }
  try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 300 -Uri "http://localhost:$webPort$p" | Out-Null } catch { }
}
# The run itself is scripts/ci-flows.sh, the script CI calls (D-133). It runs under Git Bash (the WSL bash has no Node); the backend was put
# on the mock above, so the script is told not to do it again.
$gitBash = Join-Path (Split-Path (Split-Path (Get-Command git).Source)) 'bin\bash.exe'
$env:FLOWS_AI_MOCK = 'caller'
& $gitBash (Join-Path $root 'scripts\ci-flows.sh') @names
$failedCount = $LASTEXITCODE
if ($null -eq $failedCount) { $failedCount = 0 }
Write-Output ('SUMMARY: ' + $(if ($failedCount) { "$failedCount script(s) failed (see FAILED above)" } else { 'all passed' }))
$failed = if ($failedCount -gt 0) { @(1..$failedCount) } else { @() }
}
finally { Exit-AiMock }
exit $failed.Count
