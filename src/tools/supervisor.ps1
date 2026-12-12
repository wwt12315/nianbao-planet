# 年报星球 · 守护进程
# 每 20 秒检查一次 3210 端口，没在监听就启动 node。
# 由 install-autostart.bat 注册到开机启动项，窗口是隐藏的。

$ErrorActionPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $root 'data'
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

$supervisorLog = Join-Path $dataDir 'supervisor.log'
$outLog = Join-Path $dataDir 'server.out.log'
$errLog = Join-Path $dataDir 'server.err.log'

function Test-Listening {
  $lines = & netstat -ano 2>$null | Select-String ':3210\s+.*LISTENING'
  return [bool]$lines
}

while ($true) {
  if (-not (Test-Listening)) {
    # 只监听本机：别人访问不到，自己调试够用
    # 路演要给别人看时，改用 start-lan.bat（它监听 0.0.0.0）
    $env:HOST = '::'
    $env:PORT = '3210'
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    Add-Content -Path $supervisorLog -Value "[$stamp] 检测到服务未运行，启动中"
    Start-Process -FilePath 'node' `
      -ArgumentList 'server.js' `
      -WorkingDirectory $root `
      -WindowStyle Hidden `
      -RedirectStandardOutput $outLog `
      -RedirectStandardError $errLog
  }
  Start-Sleep -Seconds 20
}
