#!/usr/bin/env python3
"""按 DOM 精确定位并点击：CDP 找元素矩形 -> Input.dispatchMouseEvent 点中心。
无需猜像素，坐标由浏览器自己算，等价于人类用眼睛对准元素点击。

用法：
  webclick.py --text "Sign in"
  webclick.py --selector "button[type=submit]" --index 0
  webclick.py --text "登录" --dry       # 只定位不点击
  webclick.py --list                    # 列出可点击元素
"""
import argparse
import json
import sys
import urllib.request

try:
    import websocket  # websocket-client
except Exception as e:
    print(json.dumps({'ok': False, 'error': 'websocket-client missing: %s' % e}, ensure_ascii=False))
    sys.exit(3)

CDP_HTTP = 'http://127.0.0.1:9222'


def list_targets():
    with urllib.request.urlopen(CDP_HTTP + '/json', timeout=5) as r:
        return json.load(r)


def pick_page():
    pages = [t for t in list_targets() if t.get('type') == 'page' and t.get('webSocketDebuggerUrl')]
    if not pages:
        return None
    # 优先非 devtools、非空白页
    pages.sort(key=lambda t: (t.get('url', '').startswith('devtools://'), t.get('url', '') == 'about:blank'))
    return pages[0]


class CDP:
    def __init__(self, url, timeout=15):
        self.ws = websocket.create_connection(url, timeout=timeout, suppress_origin=True)
        self.n = 0

    def call(self, method, params=None):
        self.n += 1
        mid = self.n
        self.ws.send(json.dumps({'id': mid, 'method': method, 'params': params or {}}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get('id') == mid:
                return msg

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass


LOCATE_JS = r"""
(function(){
  const SEL = %s, TXT = %s, IDX = %d, LIST = %s;
  function visible(el){
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05;
  }
  const SELQ = 'a,button,[role=button],input,select,textarea,summary,label,[onclick],[tabindex]';
  let cands = [];
  if (LIST) {
    cands = Array.from(document.querySelectorAll(SELQ)).filter(visible);
  } else if (SEL) {
    cands = Array.from(document.querySelectorAll(SEL)).filter(visible);
  } else {
    const all = Array.from(document.querySelectorAll(SELQ)).filter(visible);
    const t = (TXT || '').trim();
    cands = all.filter(function(e){
      const s = ((e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('title') || '') + '').trim();
      return s && s.indexOf(t) >= 0;
    });
    // 文字完全相等的排前面
    cands.sort(function(a, b){
      const sa = ((a.innerText || a.value || '') + '').trim(), sb = ((b.innerText || b.value || '') + '').trim();
      const ea = sa === t ? 0 : 1, eb = sb === t ? 0 : 1;
      return ea - eb;
    });
  }
  if (LIST) {
    return {ok: true, list: cands.slice(0, 40).map(function(e){
      const r = e.getBoundingClientRect();
      return {tag: e.tagName, text: ((e.innerText || e.value || e.getAttribute('aria-label') || '') + '').trim().slice(0, 40),
              x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2)};
    })};
  }
  const el = cands[IDX] || cands[0];
  if (!el) return {ok: false, error: 'not_found', count: cands.length};
  el.scrollIntoView({block: 'center', inline: 'center'});
  const r = el.getBoundingClientRect();
  return {ok: true, count: cands.length, tag: el.tagName,
          text: ((el.innerText || el.value || el.getAttribute('aria-label') || '') + '').trim().slice(0, 60),
          x: r.left + r.width/2, y: r.top + r.height/2, w: r.width, h: r.height,
          vw: innerWidth, vh: innerHeight};
})()
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--text', default='')
    ap.add_argument('--selector', default='')
    ap.add_argument('--index', type=int, default=0)
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--list', action='store_true')
    args = ap.parse_args()

    page = pick_page()
    if not page:
        print(json.dumps({'ok': False, 'error': 'no_page (Chromium 未开 --remote-debugging-port=9222)'}, ensure_ascii=False))
        sys.exit(4)

    cdp = CDP(page['webSocketDebuggerUrl'])
    try:
        expr = LOCATE_JS % (json.dumps(args.selector), json.dumps(args.text), args.index, 'true' if args.list else 'false')
        res = cdp.call('Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': False})
        val = (((res.get('result') or {}).get('result') or {}).get('value')) or {}
        if not val.get('ok'):
            print(json.dumps({'ok': False, 'error': val.get('error') or 'locate_failed', 'url': page.get('url')}, ensure_ascii=False))
            sys.exit(5)

        if args.list:
            print(json.dumps({'ok': True, 'url': page.get('url'), 'items': val.get('list', [])}, ensure_ascii=False))
            return

        x, y = float(val['x']), float(val['y'])
        if not args.dry:
            for t in ('mouseMoved', 'mousePressed', 'mouseReleased'):
                p = {'type': t, 'x': x, 'y': y, 'button': 'left', 'clickCount': 1}
                cdp.call('Input.dispatchMouseEvent', p)
        print(json.dumps({'ok': True, 'clicked': (not args.dry), 'url': page.get('url'),
                          'tag': val.get('tag'), 'text': val.get('text'),
                          'viewport': [val.get('vw'), val.get('vh')],
                          'point': [round(x, 1), round(y, 1)],
                          'size': [round(val.get('w', 0), 1), round(val.get('h', 0), 1)],
                          'count': val.get('count')}, ensure_ascii=False))
    finally:
        cdp.close()


if __name__ == '__main__':
    main()
