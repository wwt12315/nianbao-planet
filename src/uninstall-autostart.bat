@echo off
chcp 65001 >nul
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "VBS=%STARTUP%\NianbaoPlanet.vbs"

echo 正在取消开机自启并停止服务...
if exist "%VBS%" (
  del "%VBS%"
  echo 已删除启动项：%VBS%
) else (
  echo 没有找到启动项，可能本来就没设置。
)

powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*supervisor.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3210" ^| findstr "LISTENING"') do taskkill /F /PID %%p >nul 2>&1

echo.
echo 已取消自启，服务已停止。
pause
