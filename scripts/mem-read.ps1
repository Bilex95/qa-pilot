# Free memory in GB for the watchdog (BL-086), or $null when it cannot be read. Dot sourced by mem-watch.ps1 and mem-monitor.ps1.
# QAP_MEMWATCH_FAKE_FILE (tests) names a file with a fake reading. It can only make the watchdog stricter: the lower of the fake and the
# real value counts, and a fake that is not a number means "cannot be read".
function Get-FreeGb {
    $kb = $null
    try {
        if (Test-Path '/proc/meminfo') {
            $line = Select-String -Path '/proc/meminfo' -Pattern '^MemAvailable:\s+(\d+)' -ErrorAction Stop
            $kb = [double]$line.Matches[0].Groups[1].Value
        }
        else { $kb = [double](Get-CimInstance Win32_OperatingSystem -ErrorAction Stop).FreePhysicalMemory }
    }
    catch { }
    if (-not $kb -or $kb -le 0) { return $null }
    $gb = $kb / 1MB
    if ($env:QAP_MEMWATCH_FAKE_FILE) {
        try { $fake = [double]::Parse((Get-Content -Raw -ErrorAction Stop $env:QAP_MEMWATCH_FAKE_FILE).Trim(), [cultureinfo]::InvariantCulture) }
        catch { return $null }
        $gb = [Math]::Min($gb, $fake)
    }
    return $gb
}

# Gate markers written since the job started are removed: a job the watchdog stopped leaves none
function Remove-MarkersSince([string]$Root, [datetime]$SinceUtc) {
    $dir = Join-Path $Root '.gate/markers'
    if (Test-Path $dir) {
        Get-ChildItem $dir -File | Where-Object { $_.LastWriteTimeUtc -ge $SinceUtc } | Remove-Item -Force -ErrorAction SilentlyContinue
    }
}
