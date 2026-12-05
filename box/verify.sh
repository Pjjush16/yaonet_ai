#!/usr/bin/env bash
# 端到端检查：CDP 调试端口 / 截图 / 元素标注 / DOM 点击 / AT-SPI
# 全部通过，说明 Agent 的 shell、截图、点击三类工具在这台沙箱上能用。
set -uo pipefail

DEST="${AGENT_TOOLS_DIR:-/data/home/agent-tools}"
export DISPLAY="${DISPLAY:-:1}"
TMP=/tmp/yao-verify
mkdir -p "$TMP"
fail=0

echo "== 1/5 Chromium 调试端口 =="
bash "$DEST/browser.sh"
if curl -s --max-time 3 http://127.0.0.1:9222/json/version | head -c 120; then
  echo
else
  echo "  CDP 不可达"; fail=1
fi

echo "== 2/5 截屏 =="
if scrot -o "$TMP/shot.png" 2>/dev/null && [ -s "$TMP/shot.png" ]; then
  echo "  scrot ok  $(du -h "$TMP/shot.png" | cut -f1)"
else
  echo "  scrot 失败（桌面没起？DISPLAY=$DISPLAY）"; fail=1
fi

echo "== 3/5 元素标注（see.py） =="
if python3 "$DEST/see.py" --image "$TMP/shot.png" --out "$TMP/view.png" \
     --width 1440 --annotate 1 --grid 1 > "$TMP/see.json" 2>"$TMP/see.err"; then
  python3 - "$TMP/see.json" <<'PY'
import json, sys
try:
    d = json.load(open(sys.argv[1]))
    n = len(d.get("elements") or d.get("items") or [])
    print("  see.py ok，识别元素 %d 个" % n)
except Exception as e:
    print("  see.py 输出无法解析:", e)
PY
else
  echo "  see.py 失败："; tail -3 "$TMP/see.err"; fail=1
fi

echo "== 4/5 DOM 点击定位（webclick.py） =="
if python3 "$DEST/webclick.py" --list 2>"$TMP/click.err" | head -5; then
  :
else
  echo "  webclick.py 失败："; tail -3 "$TMP/click.err"; fail=1
fi

echo "== 5/5 AT-SPI 辅助功能总线 =="
if python3 -c "import pyatspi; print('  desktops:', pyatspi.Registry.getDesktopCount())" 2>/dev/null; then
  :
else
  echo "  pyatspi 拿不到桌面（AT-SPI 没起）"; fail=1
fi

echo
if [ "$fail" -eq 0 ]; then
  echo "全部通过：这台沙箱可以跑 Agent 的界面类工具。"
else
  echo "有检查未通过，对照 docs/INSTABOX.md 的排查一节。"
fi
exit "$fail"
