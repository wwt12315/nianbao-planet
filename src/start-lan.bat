@echo off
chcp 65001 >nul
cd /d "%~dp0"
set HOST=0.0.0.0
set PORT=3210
echo ============================================
echo   年报星球 · 局域网模式
echo ============================================
echo.
echo 本机地址（其他人用这个访问）：
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do echo    http://%%a:3210
echo.
echo 如果别人打不开，先双击运行 open-firewall.bat
echo （需要右键「以管理员身份运行」）。
echo.
echo 关闭此窗口即可停止服务。
echo.
node server.js
pause
