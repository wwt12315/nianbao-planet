@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动「轻应用」...
echo 启动后请在浏览器打开 http://127.0.0.1:3210
echo 关闭此窗口即可停止服务。
echo.
node server.js
pause
