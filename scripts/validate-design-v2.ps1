# Validates the version 2 prototype in one command.
#   1. the built prototype is current (python scripts/build_prototype_v2.py --check)
#   2. contrast of all tokens, 3 themes x 2 modes (python scripts/check_contrast_v2.py)
#   3. screen coverage: every SCR id is mapped to a registered screen or to the part that builds it
#      (python scripts/check_scr_coverage_v2.py; add --final when part 4 is done)
#   4. render and accessibility check: every screen and state at 1440 and 390 px, light and dark
#      (cd e2e; node scripts/check-prototype-v2.mjs), one page at a time
# The version 1 checks stay in scripts/validate-design.ps1.
# Usage from the repo root:  powershell -ExecutionPolicy Bypass -File scripts/validate-design-v2.ps1 [-Quick]
param([switch]$Quick)
if (-not $env:QAP_MEM_WATCH) { & (Join-Path $PSScriptRoot 'mem-watch.ps1') -Script $PSCommandPath -Bound $PSBoundParameters; exit $LASTEXITCODE }
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$failed = $false

Write-Host '== Build is current'
python scripts/build_prototype_v2.py --check
if ($LASTEXITCODE -ne 0) { $failed = $true }

Write-Host '== Contrast (3 themes x 2 modes)'
python scripts/check_contrast_v2.py
if ($LASTEXITCODE -ne 0) { $failed = $true }

Write-Host '== Screen coverage (SCR ids against the registered screens)'
python scripts/check_scr_coverage_v2.py
if ($LASTEXITCODE -ne 0) { $failed = $true }

Write-Host '== Render, layout and axe'
Push-Location e2e
if ($Quick) { node scripts/check-prototype-v2.mjs --skip-extras --widths=390 --modes=light } else { node scripts/check-prototype-v2.mjs }
if ($LASTEXITCODE -ne 0) { $failed = $true }
Pop-Location

Write-Host '== Keyboard walk and overlays (focus order, traps, Escape, focus return)'
Push-Location e2e
node scripts/check-keyboard-v2.mjs
if ($LASTEXITCODE -ne 0) { $failed = $true }
Pop-Location

Write-Host '== Reduced motion (no animation or transition over 1 ms)'
Push-Location e2e
node scripts/check-reduced-motion-v2.mjs
if ($LASTEXITCODE -ne 0) { $failed = $true }
Pop-Location

if ($failed) { Write-Host 'DESIGN V2 VALIDATION FAILED'; exit 1 }
Write-Host 'DESIGN V2 VALIDATION PASSED'
