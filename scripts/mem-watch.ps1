# Runs one heavy job under the memory watchdog (BL-086, D-152). The job runs in a child PowerShell; scripts/mem-monitor.ps1 samples free
# memory beside it and, below the one threshold (scripts/mem-floor.ps1) or when memory cannot be read, stops the job itself, its processes in
# WSL and this project's containers, and records the event in docs/BACKLOG.md (BL-083). The exit code is then 3 and no gate marker stays.
# Heavy scripts call this on themselves; by hand:
#   & <repo>\scripts\mem-watch.ps1 -Script npm -ArgList run,build
param(
    [Parameter(Mandatory = $true)][string]$Script,
    [System.Collections.IDictionary]$Bound = @{},
    [string[]]$ArgList = @(),
    [string]$Backlog = ''  # where a stop is recorded; empty means docs/BACKLOG.md (tests pass a temp file)
)
. (Join-Path $PSScriptRoot 'mem-read.ps1')
$root = Split-Path -Parent $PSScriptRoot
$floor = [double](& (Join-Path $PSScriptRoot 'mem-floor.ps1') -PrintFloor)
$name = Split-Path -Leaf $Script

$free = Get-FreeGb
if ($null -eq $free -or $free -lt $floor) {
    [Console]::Error.WriteLine("mem-watch: free memory is below the threshold or cannot be read, $name is not started")
    exit 3
}

function ConvertTo-Literal($Value) { "'" + ([string]$Value).Replace("'", "''") + "'" }
$line = '& ' + (ConvertTo-Literal $Script)
foreach ($key in $Bound.Keys) {
    $v = $Bound[$key]
    if ($v -is [System.Management.Automation.SwitchParameter]) { $line += " -${key}:`$$([bool]$v)".ToLower() }
    elseif ($v -is [array]) { $line += " -$key @(" + (@($v | ForEach-Object { ConvertTo-Literal $_ }) -join ',') + ')' }
    else { $line += " -$key " + (ConvertTo-Literal $v) }
}
foreach ($a in $ArgList) { $line += ' ' + (ConvertTo-Literal $a) }

$job = [guid]::NewGuid().ToString('N')
$gate = Join-Path $root '.gate'
New-Item -ItemType Directory -Force $gate | Out-Null
$base = Join-Path $gate "mem-watch-$job"
$shell = (Get-Process -Id $PID).Path
$started = [datetime]::UtcNow.AddSeconds(-1)
if (-not $Backlog) { $Backlog = Join-Path $root 'docs/BACKLOG.md' }
$monitorArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $PSScriptRoot 'mem-monitor.ps1') + '"'),
    '-JobId', $job, '-ParentPid', "$PID", '-JobName', $name, '-Backlog', ('"' + $Backlog + '"'))
$hidden = @{}
if ([IO.Path]::DirectorySeparatorChar -eq '\') { $hidden = @{ WindowStyle = 'Hidden' } }

$oldWatch = $env:QAP_MEM_WATCH
$oldWslEnv = $env:WSLENV
$monitor = $null
$code = 1
try {
    $monitor = Start-Process -FilePath $shell -ArgumentList $monitorArgs -PassThru @hidden
    # the tag travels into WSL, so the watchdog can find this job's processes there and nobody else's
    $env:QAP_MEM_WATCH = $job
    $env:WSLENV = if ($env:WSLENV) { "$($env:WSLENV):QAP_MEM_WATCH" } else { 'QAP_MEM_WATCH' }
    $spec = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($line))
    & $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'mem-job.ps1') -PidFile "$base.pid" -Spec $spec
    $code = $LASTEXITCODE
}
finally {
    $env:QAP_MEM_WATCH = $oldWatch
    $env:WSLENV = $oldWslEnv
    if (Test-Path "$base.trip") {
        # let the monitor finish stopping the Linux side and writing the record
        if ($monitor) { $null = $monitor.WaitForExit(180000) }
        Remove-MarkersSince $root $started
        [Console]::Error.WriteLine("mem-watch: $name was STOPPED for memory: $(Get-Content -Raw "$base.trip") (recorded in docs/BACKLOG.md BL-083)")
        $code = 3
    }
    elseif (-not $monitor -or $monitor.HasExited) {
        Remove-MarkersSince $root $started
        [Console]::Error.WriteLine("mem-watch: the watchdog was not running beside $name, the result does not count")
        $code = 3
    }
    if ($monitor -and -not $monitor.HasExited) { Stop-Process -Id $monitor.Id -Force -ErrorAction SilentlyContinue }
    Remove-Item "$base.pid", "$base.trip" -Force -ErrorAction SilentlyContinue
}
exit $code
