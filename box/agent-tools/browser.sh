#!/bin/bash
# 确保 Chromium 以 CDP 调试端口运行（幂等）。已就绪则直接退出。
if curl -s --max-time 2 http://127.0.0.1:9222/json/version >/dev/null 2>&1; then
  echo "CDP_READY"
  exit 0
fi
python3 - <<'PY'
import os, signal, time, subprocess
pids = []
for p in os.listdir('/proc'):
    if not p.isdigit():
        continue
    try:
        cmd = open('/proc/%s/cmdline' % p, 'rb').read().decode('utf-8', 'ignore')
    except Exception:
        continue
    if '/usr/lib/chromium/chromium' in cmd and '--type=' not in cmd and '--crashpad' not in cmd:
        pids.append(int(p))
for p in pids:
    try:
        os.kill(p, signal.SIGTERM)
    except Exception:
        pass
if pids:
    time.sleep(3)
env = dict(os.environ, DISPLAY=os.environ.get('DISPLAY', ':1'),
           DBUS_SESSION_BUS_ADDRESS='unix:path=/run/user/1000/bus')
subprocess.Popen(['/usr/lib/chromium/chromium', '--remote-debugging-port=9222', '--remote-allow-origins=*',
                  '--force-renderer-accessibility', '--no-first-run', 'about:blank'],
                 env=env, stdout=open('/tmp/chromium.log', 'w'), stderr=subprocess.STDOUT, start_new_session=True)
PY
for i in $(seq 1 15); do
  if curl -s --max-time 2 http://127.0.0.1:9222/json/version >/dev/null 2>&1; then
    echo "CDP_STARTED"
    exit 0
  fi
  sleep 1
done
echo "CDP_FAILED" >&2
exit 5
