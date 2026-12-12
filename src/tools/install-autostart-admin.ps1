# Nianbao Planet - install autostart scheduled task (requires admin)
# Registers a logon task that runs the supervisor (which keeps node alive).

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$supervisor = Join-Path $root 'tools\supervisor.ps1'
$logDir = Join-Path $root 'data'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir 'autostart-install.log'

function Log([string]$message) {
  Add-Content -LiteralPath $log -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message)
}

try {
  Log 'start'
  Log ("supervisor exists: " + (Test-Path -LiteralPath $supervisor))
  Log ("user: " + $env:USERDOMAIN + "\" + $env:USERNAME)

  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $supervisor)
  $trigger = New-ScheduledTaskTrigger -AtLogOn
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero)
  $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Highest

  Register-ScheduledTask -TaskName 'NianbaoPlanet' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Nianbao Planet autostart' -Force | Out-Null
  Log 'registered'

  Start-ScheduledTask -TaskName 'NianbaoPlanet'
  Log 'started'
  Log 'OK'
}
catch {
  Log ("FAILED: " + $_.Exception.Message)
  Log ("at: " + $_.InvocationInfo.PositionMessage)
}
