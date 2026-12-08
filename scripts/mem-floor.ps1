# The ONE memory threshold of the build machine (owner, 7 Dec 2026, BL-083): a heavy job does not start with less than this much free
# physical memory. Every script that starts one calls this file; the number is written nowhere else in scripts/. Memory that cannot be
# read refuses too. Exit 0: go. Exit 3: do not start.
param([switch]$PrintFloor)  # the watchdog (mem-watch.ps1) asks for the number instead of writing it again
$minFreeGb = 1.5
if ($PrintFloor) { $minFreeGb.ToString([cultureinfo]::InvariantCulture); return }

$freeKb = $null
try { $freeKb = [double](Get-CimInstance Win32_OperatingSystem -ErrorAction Stop).FreePhysicalMemory } catch { }
if (-not $freeKb -or $freeKb -le 0) {
    [Console]::Error.WriteLine('mem-floor: free memory cannot be read, the job is not started')
    exit 3
}
$freeGb = $freeKb / 1MB
if ($freeGb -lt $minFreeGb) {
    [Console]::Error.WriteLine([string]::Format([cultureinfo]::InvariantCulture, 'mem-floor: {0:N2} GB free is below the {1} GB threshold, the job is not started', $freeGb, $minFreeGb))
    exit 3
}
exit 0
