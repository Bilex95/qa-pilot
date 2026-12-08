# The watchdog beside a heavy job (BL-086), started by scripts/mem-watch.ps1. Samples free memory every 2 seconds. Below the threshold, or
# when memory cannot be read: stops the job's Windows processes, then its Linux processes and this project's containers (mem-stop.ps1),
# removes the job's gate markers and records the event in the BL-083 row of docs/BACKLOG.md (a tracked file: the tree turns dirty, wanted).
param([Parameter(Mandatory = $true)][string]$JobId, [Parameter(Mandatory = $true)][int]$ParentPid, [Parameter(Mandatory = $true)][string]$JobName,
    [Parameter(Mandatory = $true)][string]$Backlog)
$env:QAP_MEM_WATCH = $null  # the watchdog and what it starts are never part of the job
. (Join-Path $PSScriptRoot 'mem-read.ps1')
$root = Split-Path -Parent $PSScriptRoot
$floor = [double](& (Join-Path $PSScriptRoot 'mem-floor.ps1') -PrintFloor)
$base = Join-Path (Join-Path $root '.gate') "mem-watch-$JobId"
$started = [datetime]::UtcNow.AddSeconds(-1)
$inv = [cultureinfo]::InvariantCulture

while ($true) {
    if (-not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) { exit 0 }
    $free = Get-FreeGb
    if ($null -eq $free -or $free -lt $floor) { break }
    Start-Sleep -Seconds 2
}
$reason = if ($null -eq $free) { 'free memory could not be read' }
          else { [string]::Format($inv, '{0:N2} GB free, below the {1} GB threshold', $free, $floor) }
Set-Content -Path "$base.trip" -Value $reason

# only the job's own tree: the pid the job wrote and everything under it
function Stop-JobTree {
    for ($i = 0; $i -lt 20 -and -not (Test-Path "$base.pid"); $i++) { Start-Sleep -Milliseconds 500 }
    $jobPid = 0
    try { $jobPid = [int](Get-Content -ErrorAction Stop "$base.pid" | Select-Object -First 1) } catch { return }
    if (-not (Get-Process -Id $jobPid -ErrorAction SilentlyContinue)) { return }
    if ([IO.Path]::DirectorySeparatorChar -eq '\') { & taskkill.exe /F /T /PID $jobPid 2>$null | Out-Null; return }
    $pairs = @(& ps -e -o 'pid=,ppid=' | ForEach-Object { , @($_.Trim() -split '\s+') })
    $tree = @($jobPid)
    for ($i = 0; $i -lt $tree.Count; $i++) { $tree += @($pairs | Where-Object { [int]$_[1] -eq $tree[$i] } | ForEach-Object { [int]$_[0] }) }
    foreach ($p in $tree) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }
}

Stop-JobTree
try { & (Join-Path $PSScriptRoot 'mem-stop.ps1') -JobId $JobId } catch { $reason += '; the WSL side could not be stopped' }
Remove-MarkersSince $root $started

$utf8 = New-Object System.Text.UTF8Encoding($false)
$note = " Watchdog $([datetime]::UtcNow.ToString('yyyy-MM-dd HH:mm', $inv)) UTC: stopped $JobName ($reason)."
$text = if (Test-Path $backlog) { [IO.File]::ReadAllText($backlog, $utf8) } else { '' }
$row = [regex]::Match($text, '(?m)^\| BL-083 \|[^\r\n]*')
if ($row.Success -and $row.Value.LastIndexOf(' | ') -gt 0) {
    $text = $text.Insert($row.Index + $row.Value.LastIndexOf(' | '), $note)
}
else { $text = $text.TrimEnd() + "`n| BL-083 |$note | watchdog |`n" }
[IO.File]::WriteAllText($backlog, $text, $utf8)
exit 0
