@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "VBS=%STARTUP%\NianbaoPlanet.vbs"

echo ============================================
echo   年报星球 · 开机自启 + 崩溃自动重启
echo ============================================
echo.

if not exist "%STARTUP%" mkdir "%STARTUP%"

> "%VBS%" echo Set sh = CreateObject("WScript.Shell")
>> "%VBS%" echo sh.Run "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""%ROOT%tools\supervisor.ps1""", 0, False

if not exist "%VBS%" (
  echo 写入启动项失败，请检查文件夹权限。
  pause
  exit /b 1
)

echo 已写入开机启动项：
echo   %VBS%
echo.
echo 正在启动守护进程...
start "" powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%ROOT%tools\supervisor.ps1"
echo 已启动，最多等 20 秒服务就绪。
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%tools\status.ps1"
pause
