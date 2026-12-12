#!/usr/bin/env bash
# 年报星球 · macOS / Linux 启动脚本
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "需要先安装 Node.js（建议 18 以上）：https://nodejs.org"
  exit 1
fi

echo "正在启动年报星球…"
echo "地址：http://127.0.0.1:3210"
echo "关闭终端即可停止服务。"
echo
HOST=127.0.0.1 PORT=3210 node server.js
