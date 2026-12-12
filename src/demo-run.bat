@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================
echo   年报星球 · 路演一键启动
echo ============================================
echo.

echo [1/3] 检查服务是否在运行...
powershell -NoProfile -ExecutionPolicy Bypass -Command "if (Get-NetTCPConnection -LocalPort 3210 -State Listen -ErrorAction SilentlyContinue) { Write-Host '  已在运行' } else { Start-Process -FilePath 'node' -ArgumentList 'server.js' -WorkingDirectory '%CD%' -WindowStyle Hidden; Start-Sleep -Seconds 3; Write-Host '  已启动' }"

echo [2/3] 写入演示数据（可重复执行）...
node tools\seed-demo.js http://127.0.0.1:3210

echo [3/3] 打开浏览器...
start "" http://127.0.0.1:3210/space

echo.
echo 演示账号：
echo   阿岚  demo_lan / demo123456
echo   阿森  demo_sen / demo123456
echo.
echo 建议：按 F11 全屏，关闭微信/QQ 通知。
echo 页面打不开时运行 status.bat 查看状态。
pause
