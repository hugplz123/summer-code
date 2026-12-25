param(
    [string]$TaskName = "MinerDashboard-BlossomGoveeHourly"
)

$ErrorActionPreference = "Stop"
$collector = Join-Path $PSScriptRoot "collect-blossom-govee.cmd"
if (-not (Test-Path -LiteralPath $collector)) {
    throw "Collector not found: $collector"
}

$action = New-ScheduledTaskAction `
    -Execute $collector `
    -WorkingDirectory $PSScriptRoot
$now = Get-Date
$nextRun = $now.Date.AddHours($now.Hour).AddHours(1).AddMinutes(5)
$trigger = New-ScheduledTaskTrigger `
    -Once `
    -At $nextRun `
    -RepetitionInterval (New-TimeSpan -Hours 1)
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Description "Collect Blossom01 Govee H5179 readings once per UTC hour." `
    -Force | Out-Null

Write-Host "Installed hourly task: $TaskName"
Write-Host "Collector: $collector"
