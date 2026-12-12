@echo off
chcp 65001 >nul
echo 正在停止年报星球（守护进程 + 服务）...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*supervisor.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3210" ^| findstr "LISTENING"') do taskkill /F /PID %%p >nul 2>&1
echo.
echo 已停止。开机自启仍然保留，下次登录会自动运行。
echo 要彻底取消自启，运行 uninstall-autostart.bat。
pause
