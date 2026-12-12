@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在写入演示数据（需要先启动 start.bat）...
echo.
node tools/seed-demo.js http://127.0.0.1:3210
echo.
echo 演示账号：
echo   阿岚  demo_lan / demo123456
echo   阿森  demo_sen / demo123456
echo.
echo 用这两个账号登录 http://127.0.0.1:3210 就能看到「四人间」星球。
pause
