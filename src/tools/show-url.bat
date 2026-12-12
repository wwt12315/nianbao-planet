@echo off
chcp 65001 >nul
title 年报星球 · 访问网址
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0status.ps1"
echo.
echo 提示：把「局域网」或「公网」那行地址复制给对方即可。
echo.
pause
