#!/usr/bin/env python3
# 截屏缩放 + AT-SPI 元素扫描 + Set-of-Mark 标注 + 坐标网格 + 点击十字
# 输出：标注图 + JSON（元素清单；坐标为整屏坐标，另附模型视图坐标）
import sys, os, json, argparse
from PIL import Image, ImageDraw, ImageFont

def load_atspi():
    # 从运行中的 XFCE 会话借 DBUS 地址；ssh 非交互 shell 默认没有
    if not os.environ.get('DBUS_SESSION_BUS_ADDRESS'):
        import glob, re
        for envf in glob.glob('/proc/[0-9]*/environ'):
            try:
                data = open(envf, 'rb').read().split(b'\0')
                kv = dict(x.decode('utf-8', 'ignore').split('=', 1) for x in data if b'=' in x)
            except Exception:
                continue
            if kv.get('DBUS_SESSION_BUS_ADDRESS') and ('xfce4-session' in kv.get('_', '')):
                os.environ['DBUS_SESSION_BUS_ADDRESS'] = kv['DBUS_SESSION_BUS_ADDRESS']
                os.environ.setdefault('DISPLAY', kv.get('DISPLAY', ':1'))
                break
    import pyatspi
    return pyatspi

CLICK_ROLES = {
    'push button', 'toggle button', 'check box', 'radio button', 'menu item',
    'combo box', 'text', 'entry', 'link', 'page tab', 'tab', 'list item',
    'slider', 'spin button', 'table cell', 'icon', 'label', 'menu',
}

def scan(pyatspi, max_items=140):
    desktop = pyatspi.Registry.getDesktop(0)
    items = []
    seen_boxes = []

    def add(node, role, name, x, y, w, h, app):
        if w < 6 or h < 6:
            return
        if w * h > 0.85 * 1920 * 1080:
            return
        box = (x, y, w, h)
        for b in seen_boxes:
            ix = max(0, min(x + w, b[0] + b[2]) - max(x, b[0]))
            iy = max(0, min(y + h, b[1] + b[3]) - max(y, b[1]))
            inter = ix * iy
            if inter and inter / float(min(w * h, b[2] * b[3])) > 0.9:
                return
        seen_boxes.append(box)
        items.append({
            'role': role, 'name': (name or '').strip()[:80], 'app': app,
            'x': x, 'y': y, 'w': w, 'h': h,
        })

    def walk(node, depth, app, is_root=False):
        if len(items) >= max_items * 3 or depth > 24:
            return
        if not is_root:
            try:
                state = node.getState()
                if not (state.contains(pyatspi.STATE_VISIBLE) and state.contains(pyatspi.STATE_SHOWING)):
                    return
            except Exception:
                return
        try:
            role = node.getRoleName()
        except Exception:
            role = ''
        try:
            name = node.name or ''
        except Exception:
            name = ''
        try:
            comp = node.queryComponent()
            ext = comp.getExtents(pyatspi.XY_SCREEN)
            x, y, w, h = ext.x, ext.y, ext.width, ext.height
        except Exception:
            x = y = w = h = 0

        if w and h and x + w > 0 and y + h > 0:
            actionable = False
            try:
                actionable = node.queryAction().nActions > 0
            except Exception:
                actionable = False
            if actionable or role in CLICK_ROLES:
                add(node, role, name, x, y, w, h, app)

        try:
            count = node.childCount
        except Exception:
            count = 0
        for i in range(count):
            try:
                child = node.getChildAtIndex(i)
            except Exception:
                continue
            if child is None:
                continue
            walk(child, depth + 1, app)

    for i in range(desktop.childCount):
        try:
            app_node = desktop.getChildAtIndex(i)
            app_name = app_node.name or ''
        except Exception:
            continue
        walk(app_node, 0, app_name, is_root=True)

    # 面积小的（按钮/图标）优先，面积大的文本区后置；保持阅读顺序稳定
    items.sort(key=lambda e: (e['y'], e['x']))
    items = items[:max_items]
    for idx, e in enumerate(items, 1):
        e['id'] = idx
    return items


def draw_grid(draw, vw, vh, step=128):
    """在模型视图上画坐标网格：每 step 像素一条淡线，每 2*step 标一次数字。
    目的是让模型不靠“感觉”估坐标，而是直接读网格线定位。"""
    color = (120, 170, 235)
    label_color = (70, 110, 190)
    try:
        font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11)
    except Exception:
        font = ImageFont.load_default()

    x = step
    while x < vw:
        draw.line([(x, 0), (x, vh)], fill=color, width=1)
        x += step
    y = step
    while y < vh:
        draw.line([(0, y), (vw, y)], fill=color, width=1)
        y += step

    # 顶部/左侧刻度数字（每 2*step 标一次，避免遮挡）
    x = 0
    while x < vw:
        txt = str(x)
        draw.text((x + 1, 1), txt, fill=label_color, font=font)
        x += step * 2
    y = 0
    while y < vh:
        txt = str(y)
        draw.text((1, y + 1), txt, fill=label_color, font=font)
        y += step * 2


def draw_mark(draw, vx, vy, vw, vh):
    """在点击位置画洋红十字：让模型下一轮直接看到“我刚才点在哪”，自行校正。"""
    r = 12
    color = (255, 0, 200)
    draw.line([(vx - r, vy), (vx + r, vy)], fill=color, width=2)
    draw.line([(vx, vy - r), (vx, vy + r)], fill=color, width=2)
    draw.ellipse([vx - 5, vy - 5, vx + 5, vy + 5], outline=color, width=2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--image', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--width', type=int, default=1280)
    ap.add_argument('--annotate', type=int, default=1)
    ap.add_argument('--grid', type=int, default=128)   # 0 = 不画网格
    ap.add_argument('--mark', type=str, default='')     # 整屏坐标 "x,y"
    args = ap.parse_args()

    im = Image.open(args.image).convert('RGB')
    sw, sh = im.size
    vw = min(args.width, sw)
    vh = int(round(sh * vw / float(sw)))
    view = im.resize((vw, vh), Image.LANCZOS)

    items = []
    if args.annotate:
        try:
            pyatspi = load_atspi()
            items = scan(pyatspi)
        except Exception as e:
            items = []
            print('A11Y_FAILED: %s' % e, file=sys.stderr)

    draw = ImageDraw.Draw(view)
    if args.grid and args.grid > 0:
        draw_grid(draw, vw, vh, args.grid)

    if args.annotate:
        try:
            font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13)
        except Exception:
            font = ImageFont.load_default()
        sx = vw / float(sw); sy = vh / float(sh)
        for e in items:
            vx, vy = e['x'] * sx, e['y'] * sy
            vwid, vhei = e['w'] * sx, e['h'] * sy
            e['vx'], e['vy'], e['vw'], e['vh'] = int(vx), int(vy), max(1, int(vwid)), max(1, int(vhei))
            draw.rectangle([vx, vy, vx + vwid, vy + vhei], outline=(255, 64, 64), width=2)
            label = str(e['id'])
            tw = draw.textlength(label, font=font)
            tx = max(0, min(vw - tw - 4, vx))
            ty = max(0, vy - 16)
            draw.rectangle([tx, ty, tx + tw + 4, ty + 15], fill=(255, 64, 64))
            draw.text((tx + 2, ty), label, fill=(255, 255, 255), font=font)

    if args.mark:
        try:
            mx, my = [int(float(v)) for v in args.mark.split(',')[:2]]
            sx = vw / float(sw); sy = vh / float(sh)
            draw_mark(draw, int(mx * sx), int(my * sy), vw, vh)
        except Exception as e:
            print('MARK_FAILED: %s' % e, file=sys.stderr)

    view.save(args.out, 'PNG', optimize=True)
    print(json.dumps({
        'screen': {'w': sw, 'h': sh},
        'view': {'w': vw, 'h': vh},
        'scale': round(sw / float(vw), 6),
        'annotated': bool(args.annotate),
        'grid': args.grid,
        'count': len(items),
        'items': items,
    }, ensure_ascii=False))


if __name__ == '__main__':
    main()
