# 显示服务状态和当前访问地址

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot

function Get-LanIp {
  $line = (ipconfig | Select-String -Pattern 'IPv4' | Select-Object -First 1)
  if (-not $line) { return $null }
  return ($line.ToString() -split ':')[-1].Trim()
}

$listening = & netstat -ano 2>$null | Select-String ':3210\s+.*LISTENING'
$ip = Get-LanIp

Write-Host ''
Write-Host '  年报星球 · 运行状态' -ForegroundColor Cyan
Write-Host '  --------------------------------'
if ($listening) {
  Write-Host '  服务状态：运行中' -ForegroundColor Green
} else {
  Write-Host '  服务状态：未运行（双击 start.bat 启动）' -ForegroundColor Yellow
}

Write-Host ''
Write-Host '  本机（自己用）：' -ForegroundColor Gray
Write-Host '    http://127.0.0.1:3210'
Write-Host ''

if ($ip) {
  Write-Host '  局域网（同一个 WiFi 的人用）：' -ForegroundColor Gray
  Write-Host "    http://${ip}:3210" -ForegroundColor White
} else {
  Write-Host '  局域网：未检测到网卡地址' -ForegroundColor Yellow
}
Write-Host ''

$v6line = (ipconfig | Select-String -Pattern 'IPv6 Address' | Select-Object -First 1)
$v6 = $null
if ($v6line) {
  $v6 = ([regex]::Match($v6line.ToString(), '([0-9a-fA-F:]{10,})')).Groups[1].Value
}

Write-Host '  ★ 公网（手机流量 / 外网的人用）：' -ForegroundColor Yellow
if ($v6) {
  Write-Host "    http://[$v6]:3210" -ForegroundColor Yellow
  Write-Host '    （地址带方括号；对方网络要支持 IPv6，地址会随网络变化）' -ForegroundColor DarkGray
} else {
  Write-Host '    当前网络没有公网 IPv6 地址' -ForegroundColor Yellow
}

Write-Host ''
Write-Host "  计算机名：http://$env:COMPUTERNAME`:3210" -ForegroundColor DarkGray
Write-Host '  日志：data\server.out.log / data\supervisor.log' -ForegroundColor DarkGray
Write-Host ''
