@echo off
chcp 65001 >nul
net session >nul 2>&1
if errorlevel 1 (
  echo.
  echo 需要管理员权限。
  echo 请关掉这个窗口，右键点击 open-firewall.bat，选择「以管理员身份运行」。
  echo.
  pause
  exit /b 1
)
echo 正在放行 TCP 3210 端口...
netsh advfirewall firewall delete rule name="Nianbao Planet 3210" >nul 2>&1
netsh advfirewall firewall add rule name="Nianbao Planet 3210" dir=in action=allow protocol=TCP localport=3210 profile=any
if errorlevel 1 (
  echo 添加失败，请把上面的错误信息发给开发者。
) else (
  echo.
  echo 已放行。现在同一网络下的人可以用 http://你的IP:3210 访问了。
  echo 想撤销：netsh advfirewall firewall delete rule name="Nianbao Planet 3210"
)
echo.
pause
