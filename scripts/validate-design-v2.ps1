# Validates the version 2 prototype in one command.
#   1. the built prototype is current (python scripts/build_prototype_v2.py --check)
#   2. contrast of all tokens, 3 themes x 2 modes (python scripts/check_contrast_v2.py)
#   3. render and accessibility check: every screen and state at 1440 and 390 px, light and dark
#      (cd e2e; node scripts/check-prototype-v2.mjs), one page at a time
# The version 1 checks stay in scripts/validate-design.ps1.
# Usage from the repo root:  powershell -ExecutionPolicy Bypass -File scripts/validate-design-v2.ps1 [-Quick]
param([switch]$Quick)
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

Write-Host '== Render, layout and axe'
Push-Location e2e
if ($Quick) { node scripts/check-prototype-v2.mjs --skip-extras --widths=390 --modes=light } else { node scripts/check-prototype-v2.mjs }
if ($LASTEXITCODE -ne 0) { $failed = $true }
Pop-Location

if ($failed) { Write-Host 'DESIGN V2 VALIDATION FAILED'; exit 1 }
Write-Host 'DESIGN V2 VALIDATION PASSED'
