#!/usr/bin/env bash
# 在 InstaBox 沙箱里准备 Agent 执行环境。
#
# 适用：InstaBox 的 agent-browser 模板（Debian 13 + XFCE 桌面 + Chromium）。
# 用法：把整个 box/ 目录传到沙箱，然后 bash box/bootstrap.sh
set -euo pipefail

DEST="${AGENT_TOOLS_DIR:-/data/home/agent-tools}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "[1/4] 安装系统依赖（apt）"
sudo apt-get update -qq
sudo apt-get install -y -qq \
  python3-pyatspi python3-pil python3-websocket \
  at-spi2-core xvfb scrot xdotool chromium

echo "[2/4] 部署 agent-tools → $DEST"
mkdir -p "$DEST"
install -m 0755 "$HERE/agent-tools/browser.sh"   "$DEST/browser.sh"
install -m 0755 "$HERE/agent-tools/see.py"       "$DEST/see.py"
install -m 0755 "$HERE/agent-tools/webclick.py"  "$DEST/webclick.py"

echo "[3/4] 拉起 Chromium 调试端口（幂等）"
bash "$DEST/browser.sh" || echo "  CDP 未就绪，请看 docs/INSTABOX.md 的排查一节"

echo "[4/4] 依赖自检"
python3 - <<'PY'
import sys
ok = True
for mod, name in (("pyatspi", "pyatspi"), ("PIL", "Pillow"), ("websocket", "websocket-client")):
    try:
        __import__(mod)
        print("  %-16s ok" % name)
    except Exception as e:
        ok = False
        print("  %-16s FAIL  %s" % (name, e))
sys.exit(0 if ok else 1)
PY

echo
echo "完成。跑一次端到端检查：bash $HERE/verify.sh"
