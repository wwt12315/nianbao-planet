@echo off
chcp 65001 >nul
net session >nul 2>&1
if errorlevel 1 (
  echo.
  echo 需要管理员权限：右键此文件，选择「以管理员身份运行」。
  echo.
  pause
  exit /b 1
)

echo ============================================
echo   卸载年报星球（停止服务 + 清理系统项）
echo ============================================
echo.

echo [1/3] 停止服务进程...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*supervisor.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3210" ^| findstr "LISTENING"') do taskkill /F /PID %%p >nul 2>&1
echo   已停止

echo [2/3] 删除开机自启的计划任务...
schtasks /delete /tn "NianbaoPlanet" /f >nul 2>&1
if errorlevel 1 (echo   任务不存在或删除失败) else (echo   已删除)

echo [3/3] 关闭防火墙端口 3210...
netsh advfirewall firewall delete rule name="Nianbao Planet 3210" >nul 2>&1
echo   已处理

echo.
echo 完成。代码和数据仍然在项目文件夹里，不会自动删除。
echo 要彻底清除，直接删掉整个 xuguo-app 文件夹即可。
echo.
pause
