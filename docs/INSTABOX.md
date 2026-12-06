# 在 InstaBox 上准备沙箱

Agent 的 `shell`、`read_file`、`write_file`、`computer`、`take_screenshot` 五个工具，全部作用在一台 InstaBox 沙箱里。Worker 自己不下场执行，它把命令发过去、把结果拿回来。

这份文档说清楚：要什么样的机器、怎么配、怎么验证、坏了怎么查。

## 一、机器要求

| 项 | 值 | 说明 |
| --- | --- | --- |
| 平台 | [InstaBox](https://instabox.sh) | Linux VM，接口 `https://api.instabox.sh/v1` |
| 模板 | `agent-browser`（本文基于 `2026-11-14.2815`） | 自带 XFCE 桌面、Chromium、AT-SPI |
| 规格 | 4 vCPU / 8 GiB / 16 GiB root / 20 GiB data | 再小也能跑，只是 Chromium 会吃紧 |
| 桌面 | `DISPLAY=:1`，Xvnc 在 `127.0.0.1:5901` | 面板的 Computer 标签就是这块屏 |
| 系统 | Debian 13 | 依赖装法按 Debian 写 |

模板必须带桌面。只有纯 shell 的镜像，`take_screenshot` / `computer` 这两个工具用不了。

## 二、拿到两个凭据

1. **API Key**：登录 InstaBox 面板，在 API Keys / Secrets 里创建（`ibk_...`）。
2. **Machine ID**：机器列表里那台机器，或者登录进去看 `~/MACHINE.md` 第一张表里的 `Machine ID`（`m_...`）。

拿到之后不用碰环境变量，直接去 YAONET 网页：登录 → 左侧「账户」→「自己的 InstaBox」→ 填 Key 和机器 ID → 保存，立即生效，不用重新部署。

**一人一台，各填各的**：每个用户在页面里存自己的凭据（AES-GCM 加密进 `users` 表），A 的机器 B 用不了。管理员也一样，得给自己填一份。没填的人点 Agent 会被直接提示去填。

## 三、装依赖与工具

把仓库里的 `box/` 目录传上去（面板的 Files，或 `instabox files`），然后：

```bash
bash box/bootstrap.sh
```

它做四件事：

1. `apt` 装 `python3-pyatspi python3-pil python3-websocket at-spi2-core xvfb scrot xdotool chromium`
2. 把 `agent-tools/` 三个脚本放到 `/data/home/agent-tools`
3. 拉起 Chromium 的 CDP 调试端口（9222）
4. 检查 Python 依赖是否都在

> **路径是写死的**：Worker 里三处引用 `/data/home/agent-tools/see.py`、`webclick.py`、`browser.sh`。想换位置，去 `worker/index.js` 里搜 `agent-tools` 一起改。

## 四、三个脚本各自干什么

| 文件 | 作用 |
| --- | --- |
| `browser.sh` | 幂等启动 Chromium 并开 CDP 9222。已就绪直接返回 `CDP_READY`，否则重启后返回 `CDP_STARTED`。Agent 每次点击前都会先跑它 |
| `see.py` | 截图 → 缩放 → 扫描 AT-SPI 元素树 → 画编号框、网格、点击十字 → 输出标注图 + JSON（元素名、角色、坐标）。模型看到的是带编号的界面，不是一张裸图 |
| `webclick.py` | 通过 CDP 按 DOM 精确定位并点击：`--text "登录"`、`--selector "button[type=submit]"`、`--list` 列出可点元素。坐标由浏览器算，不用猜像素 |

三者配合的逻辑：**先看（see）→ 再点（webclick）→ 点完再看**。猜坐标只作为兜底。

## 五、验证

```bash
bash box/verify.sh
```

五项全过才算能用：

```
== 1/5 Chromium 调试端口 ==    → CDP_READY / CDP_STARTED
== 2/5 截屏 ==                → scrot ok
== 3/5 元素标注（see.py） ==   → 识别元素 N 个
== 4/5 DOM 点击定位 ==         → 列出可点元素
== 5/5 AT-SPI ==              → desktops: 1
```

也可以直接在 Worker 侧验证：在网页里开 Agent 模式，说一句「看看当前屏幕」，如果回来的是带编号的截图，链路就通了。

## 六、排查

**CDP 起不来（`CDP_FAILED`）**
桌面没起。去面板的 Computer 标签点一下，让 session 起来；或者确认 `DISPLAY=:1` 有 X 在跑（`ls /tmp/.X11-unix`）。`/tmp/chromium.log` 里有 Chromium 的原始报错。

**`see.py` 报 `SEE_FAILED`，错误里提到 pyatspi / DBus**
`see.py` 会从 `/proc/*/environ` 里找 `xfce4-session` 的 DBus 地址。如果桌面进程不是 XFCE（比如自己换成了别的 WM），它就找不到，元素清单会是空的——截图仍能生成，只是没有元素框。换成 XFCE，或手动 `export DBUS_SESSION_BUS_ADDRESS=...`。

**截图是黑的**
X 在跑但没有窗口管理器，或分辨率不对。`xdotool getactivewindow getwindowname` 应该有输出；没有就说明没有活动窗口。

**`webclick.py` 报 `websocket-client missing`**
`sudo apt-get install -y python3-websocket`，或 `python3 -m pip install websocket-client`。

**Agent 说"未找到机器"**
账户里填的机器 ID 错了。注意它是机器 id（`m_...`），不是机器名。

**跑着跑着工具全失败**
沙箱被 stop 了。InstaBox 的 stop 会结束所有进程，suspend 才保留内存。看面板状态，必要时重新 start，再跑一次 `bootstrap.sh` 把 CDP 拉起来。

## 七、几条别踩的线

- **不要改 `/etc/ssh`、`/etc/instabox`、`/usr` 的权限**（`chmod -R 775`、`chown -R` 这类）。InstaBox 的 SSH 密钥从这个目录读，改坏了你自己也进不去，只能重建机器。
- 全局 `npm i -g` 报 `EACCES` 时，用 `npm config set prefix ~/.npm-global`，不要动 `/usr/local`。
- 沙箱默认**没有公网入站端口**。要在外面访问沙箱里的服务，用 `instabox-port publish 3000`，它会给你一个临时 URL；`instabox-port list` 看、`unpublish` 撤。
- 浏览器只有显示在桌面（headed）时，`take_screenshot` 才拍得到。Playwright 默认就是 headed；`INSTABOX_HEADLESS=1` 会让它变 headless，那时候截图是空的。
- 不用的时候把机器 stop 掉。这是按量计费的东西，挂着就是烧钱。
