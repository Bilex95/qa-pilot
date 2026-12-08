# The child process of scripts/mem-watch.ps1: records its pid (what the watchdog stops) and runs the job. Not meant to be run by hand.
param([Parameter(Mandatory = $true)][string]$PidFile, [Parameter(Mandatory = $true)][string]$Spec)
Set-Content -Path $PidFile -Value $PID
$line = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Spec))
$code = 0
try {
    Invoke-Expression $line
    if ($null -ne $LASTEXITCODE) { $code = $LASTEXITCODE }
}
catch {
    [Console]::Error.WriteLine("mem-job: $($_.Exception.Message)")
    $code = 1
}
exit $code
