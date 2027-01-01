<p align="center">
  <img src="assets/banner.png" alt="YAONET AI" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-2ed3a6?style=flat-square" alt="License"></a>
  <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020?style=flat-square" alt="Cloudflare">
  <img src="https://img.shields.io/badge/agent-7%20tools-555?style=flat-square" alt="7 tools">
  <img src="https://img.shields.io/badge/frontend-single%20html-2ed3a6?style=flat-square" alt="single file frontend">
</p>

<p align="center">
  自托管的 AI 对话 + Agent。一个 HTML 文件、一个 Worker、一个 D1 库，不养服务器。<br>
  <sub>这份文档只干一件事：让你把它跑起来，然后知道出问题时该看哪儿。</sub>
</p>

---

## 目录

- [先说清楚它是什么](#先说清楚它是什么)
- [它能做什么](#它能做什么)
- [长什么样](#长什么样)
- [仓库结构](#仓库结构)
- [跑起来：五步](#跑起来五步)
- [环境变量](#环境变量)
- [多用户与额度](#多用户与额度)
- [部署后自检](#部署后自检)
- [常见问题](#常见问题)
- [日常运维速查](#日常运维速查)
- [安全须知](#安全须知)
- [License](#license)

## 先说清楚它是什么

**它是什么**：一个人（或者一群人）自己部署的 AI 聊天站。模型走任何 OpenAI 兼容接口，数据落在自己的 Cloudflare D1，Agent 的每一次执行都发生在你自己的一台沙箱里。

**它不是什么**，这些别指望：

- 不是 SaaS。没有计费、没有发票、没有团队/角色权限树。
- 不是数据库级多租户。所有人共用同一个 D1、同一个 Worker，隔离靠 `user_id` 过滤。
- 不是企业级方案。没有审计日志、没有 SSO、没有操作留痕。
- 额度是**估算**的，不是账单。上游流式接口不返回 `usage`，只能按字符数折算，用来卡上限够，用来对账不行。

如果你要的是"能自己改、出了问题能自己查"的东西，往下看。

## 它能做什么

| 能力 | 需要配什么 |
| --- | --- |
| 流式对话、多模型切换、图片输入、Markdown 渲染 | 一个模型 API |
| 多会话历史、断网不白屏（本地缓存 + 服务端对齐） | D1 |
| 语音朗读（Edge TTS，失败回退 Google） | **不用配**，开箱可用 |
| 多用户：注册/审批/邀请码、会话按人隔离、月度额度 | **不用配**，首次启动自动建表 |
| 用户自带模型 Key 与沙箱凭据（BYOK） | 用户自己在「账户」里填 |
| Agent 执行命令、读写文件、操作浏览器、截图 | 每个人自己的 InstaBox 凭据（页面里填） |
| 长任务断线续跑（关掉页面也继续跑） | Workflows + `RESUME_BASE_URL` |
| 联网搜索 | 可选。不配也能搜，配了 AnySearch 更稳 |

Agent 一共 7 个工具：`shell`、`read_file`、`write_file`、`computer`、`take_screenshot`、`web_search`、`wait`。

## 长什么样

<table>
<tr>
<td width="50%"><img src="assets/screenshot-chat.png" alt="对话与执行步骤"></td>
<td width="50%"><img src="assets/screenshot-drawer.png" alt="执行过程抽屉"></td>
</tr>
<tr>
<td align="center"><sub>正文与执行步骤按真实顺序交错，思考不占版面</sub></td>
<td align="center"><sub>抽屉里是完整时间线：每一步的参数与结果</sub></td>
</tr>
</table>

## 仓库结构

```
yaonet_ai/
├── web/
│   └── index.html              # 整个前端。无构建、无 node_modules、无打包器
├── worker/
│   ├── index.js                # 整个后端。路由、鉴权、SSE、Agent 循环都在这一个文件
│   └── wrangler.toml.example   # 配置模板，复制成 wrangler.toml 再改
├── box/                        # 沙箱侧脚本，传到 InstaBox 里执行
│   ├── bootstrap.sh            # 装依赖、部署工具
│   ├── verify.sh               # 五项自检
│   └── agent-tools/            # see.py / webclick.py / browser.sh
├── docs/
│   ├── ARCHITECTURE.md         # 事件协议、缓存策略、为什么这么设计
│   ├── DEPLOY.md               # 逐步部署与排错
│   └── INSTABOX.md             # 沙箱准备、CDP 排查
└── LICENSE                     # AGPL-3.0
```

没有 `package.json`，没有构建步骤。改完 `index.html` 直接 `wrangler pages deploy`，改完 `index.js` 直接 `wrangler deploy`。

## 跑起来：五步

### 准备

三样东西，缺一个都跑不起来：

1. **Cloudflare 账号**，开通 Workers、Pages、D1。要用长任务再开 Workflows。
2. **一个 OpenAI 兼容的模型服务**。云 API（DeepSeek / 硅基流动 / NVIDIA NIM / OpenAI…）或自建的 vLLM、Ollama 都行。需要它的 **Base URL**、**API Key**、**模型 id**。
3. **Node.js 18+**，只用来跑 `wrangler`。

```bash
npm i -g wrangler
wrangler login
```

想用 Agent 的执行能力，再准备一个 [InstaBox](https://instabox.sh) 账号（拿 API Key 和机器 ID）。

### 第 1 步：建数据库

```bash
wrangler d1 create ai-db
```

输出里有一行 `database_id = "xxxxxxxx-xxxx-..."`，复制下来。表结构不用管，Worker 第一次被访问时会自己建。

### 第 2 步：填配置

```bash
cd worker
cp wrangler.toml.example wrangler.toml
```

改这几行（其余先不动）：

```toml
[vars]
AI_BASE_URL = "https://api.deepseek.com/v1"   # 根地址，必须以 /v1 结尾
AI_MODEL = "deepseek-chat"                     # 模型 id
LOGIN_USERNAME = "your-name"                   # 首个管理员，自己定
RESUME_BASE_URL = "https://ai.example.com"     # 站点根，结尾不带斜杠；暂时不知道就留占位

[[d1_databases]]
binding = "DB"
database_name = "ai-db"
database_id = "<第 1 步复制的 id>"
```

### 第 3 步：写密钥

```bash
wrangler secret put AI_API_KEY       # 模型服务的 key
wrangler secret put AUTH_SECRET      # openssl rand -hex 32
wrangler secret put LOGIN_PASSWORD   # 首个管理员的密码
```

然后部署：

```bash
wrangler deploy
```

### 第 4 步：部署前端并接路由

```bash
cd ../web
wrangler pages project create yaoai        # 首次才需要
wrangler pages deploy . --project-name yaoai --branch main
```

回到 Cloudflare 面板做两件事：

1. 给 Pages 项目 `yaoai` 绑域名，比如 `ai.example.com`
2. 同一域名下加 Worker 路由：`ai.example.com/api/*` → 你刚部署的 Worker

顺序必须是「`/api/*` 走 Worker，其余走 Pages」。做完访问 `https://ai.example.com`，看到登录页就成功了。

> 本机部署需要 `CLOUDFLARE_API_TOKEN`（权限：Workers Scripts:Edit、Pages:Edit、D1:Edit）。`*.workers.dev` 在国内常被重置，用自己的域名更稳。

### 第 5 步（可选）：准备沙箱

Agent 的所有执行动作都发生在 InstaBox 沙箱里，**一人一台，各用自己的凭据**。

```bash
# 把 box/ 目录传到沙箱，然后在沙箱里执行
bash box/bootstrap.sh
```

装好之后回到网页：登录 → 左侧「账户」→「自己的 InstaBox」→ 填 API Key（`ibk_...`）和机器 ID（`m_xxxx`，在面板机器列表或沙箱的 `~/MACHINE.md` 里）→ 保存即生效。

这份凭据跟着账号走：AES-GCM 加密后存进 `users` 表，只认填它的那个人。管理员也一样，得给自己填一份。

在沙箱里跑一次自检，五项全过就说明执行环境可用：

```bash
bash box/verify.sh
```

`bootstrap.sh` 装了什么、`see.py` / `webclick.py` / `browser.sh` 各自负责什么、CDP 起不来怎么查，见 **[docs/INSTABOX.md](docs/INSTABOX.md)**。

## 环境变量

共六节：前四节是环境变量，第五节是绑定，最后一节是不用管的东西。**打 ★ 的不填跑不起来**，其余按需。

### 一、模型

| 变量 | 必填 | 说明 | 示例 |
| --- | --- | --- | --- |
| `AI_API_KEY` | ★ | 密钥。自建 vLLM / Ollama 随便填一个非空串 | `sk-abc123` |
| `AI_BASE_URL` | ★ | 根地址，以 `/v1` 结尾。代码自己拼 `/chat/completions`，别把完整路径填进来 | `https://api.deepseek.com/v1` |
| `AI_MODEL` | ★ | 模型 id，要和上游对得上 | `deepseek-chat` |
| `AVAILABLE_MODELS` | | 逗号分隔。填多个前端才出现切换器；不填就只有 `AI_MODEL` | `m1,m2` |
| `MAX_OUTPUT_TOKENS` | | 单次输出上限，默认 `65535`。上游报 `max_tokens too large` 时会对半退让 | `32768` |

> 最常见 404 原因：Base URL 少写 `/v1`，或写成 `.../v1/chat/completions`。

### 二、登录与安全

| 变量 | 必填 | 说明 | 示例 |
| --- | --- | --- | --- |
| `AUTH_SECRET` | ★ | 签发 token 的 HMAC 密钥，同时用于加密用户自带 Key。**必须自己生成** | `openssl rand -hex 32` |
| `LOGIN_USERNAME` | ★ | 首个管理员，写在 `[vars]`。**只在第一次启动时生效一次**，之后改这里不影响已有账号 | `yaoyao` |
| `LOGIN_PASSWORD` | ★ | 首个管理员的密码，`wrangler secret put`。同样只在建库时生效 | — |
| `DEFAULT_USER_QUOTA` | | 自助注册用户的默认月度 token 额度。`-1` 不限，`0` 不给（等管理员手动分配），正数即上限。默认 200000 | `200000` |
| `DIAG_TOKEN` | | `/api/diag/*` 的令牌，走 `x-diag-token` 头。**不配就等于关闭**，建议保持关闭 | `openssl rand -hex 16` |

### 三、Workflow 续跑

| 变量 | 必填 | 说明 | 示例 |
| --- | --- | --- | --- |
| `RESUME_BASE_URL` | 用长任务则 ★ | 续跑回调自己的地址，结尾不带斜杠 | `https://ai.example.com` |
| `RESUME_TOKEN` | | 续跑内部令牌，不填回落到 `AUTH_SECRET` | 随机串 |

### 四、联网搜索（可选）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `ANYSEARCH_KEY` | | 不填也能搜，走 Firecrawl / Bing 兜底链路，只是稳定性差 |
| `ANYSEARCH_API_KEY` | | 历史兼容名，两者填一个即可 |

### 五、绑定（不是变量，但必须写在 `wrangler.toml`）

| 绑定 | 类型 | 说明 |
| --- | --- | --- |
| `DB` | D1 | **名字写死了就是 `DB`**，改成别的代码直接报错 |
| `WAIT_WORKFLOW` | Workflow | 对应 `agent-wait`，Agent 的持久等待用 |
| `AGENT_WORKFLOW` | Workflow | 对应 `agent-run`，长任务续跑用 |

Workflow 不配也能聊天，只是 Agent 跑到需要等待/续跑那一步会失败。

### 六、不用配的

- **语音朗读**：内置 Edge TTS，失败回退 Google，不需要任何 key。
- **前端接口地址**：前后端同域，前端只请求 `/api/*`，没有 `API_URL` 这种变量。
- **数据库表**：不用手写 SQL，首次请求自动建。
- **CORS**：同域部署不需要。

## 多用户与额度

一个实例可以给一群人用。不是共享口令，是真正的用户表。

- `users` 表：`id / username / pass_hash / role / status`
- 密码 **PBKDF2-SHA256（100,000 轮）**，WebCrypto 原生实现，没有第三方库
- `sessions`、`messages`、`agent_runs` 都带 `user_id`，查询一律按人过滤
- 首次启动时 `LOGIN_USERNAME` / `LOGIN_PASSWORD` 写成管理员，**历史会话自动归到它名下**
- token 里带 `uid`。改了 `AUTH_SECRET`，所有人（包括你）都要重新登录一次

### 三种注册方式（管理员在「账户 → 管理员设置」里切）

| 模式 | 行为 | 适合 |
| --- | --- | --- |
| `closed` 仅邀请码 | 不开放注册，必须输入一次性邀请码，注册即可用 | 内测、小范围 |
| `approval` 自由注册 + 审批 | 谁都能提交，进待审核队列，批准后才有额度 | 家庭、小团队 |
| `open` 自由注册 | 提交即用，自动拿默认额度 | 放开运营 |

邀请码在同一面板生成，默认 30 天有效，一次性使用，用过作废。

### 额度

- 两个维度：`quota_tokens`（月度 token）与 `quota_requests`（月度次数）
- `quota_tokens = -1` 不限，`0` 表示没分配（请求直接被拒）
- 上游流式不返回 `usage`，用量按字符数估算（≈0.6 token/字符）。够卡上限，不适合计费
- 超限时 `/api/chat` 返回 `429`，正文写「本月额度已用完（已用 / 上限）」，每月 1 日按 UTC 归零
- 管理员可以逐个改额度、停用、启用

### 用户自带 Key（BYOK）

用户可以在「账户」里填自己的模型 Key、Base URL、模型名，以及自己的 InstaBox Key 和机器 ID：

- 填了模型 Key → 请求打到**他自己的上游**，不占平台额度
- 填了 InstaBox Key → 工具跑在**他自己那台机器**上，互不可见
- 两把 Key 都用 **AES-GCM** 加密后落 D1，密钥由 `AUTH_SECRET` 派生；接口只回显后四位

`AUTH_SECRET` 一换，已保存的用户 Key 全部解不开（页面显示「已配置」但实际无效），需要用户重填。

面板上会直接写出当前用的是哪份凭据：

| 面板显示 | 含义 |
| --- | --- |
| （当前：`…abcd` · `m_xxx`） | 这个人填的，请求/工具都走他自己的上游和机器 |
| （还没填，Agent 模式用不了） | 模型 Key 或沙箱凭据缺失，需要他自己补 |

## 部署后自检

```bash
# 1. 前端和路由是否通（应返回 HTML）
curl -s -o /dev/null -w "%{http_code}\n" https://ai.example.com/

# 2. 后端是否活着（应返回 {"build":"..."}）
curl -s https://ai.example.com/api/version

# 3. 注册模式（公开接口，应返回 {"reg_mode":"..."}）
curl -s https://ai.example.com/api/site

# 4. 诊断接口（配了 DIAG_TOKEN 才有）
curl -s -H "x-diag-token: $DIAG_TOKEN" https://ai.example.com/api/diag/prompt
```

第 2 条 404 → Worker 路由没配好；500 → 多半是 `AI_BASE_URL` 或 D1 绑定填错，用 `wrangler tail` 看日志。

然后浏览器打开首页，用 `LOGIN_USERNAME` / `LOGIN_PASSWORD` 登录，随便问一句。能流式吐字就说明模型链路通了。

## 常见问题

**登录后马上掉线 / 一直 401**
`AUTH_SECRET` 改过，或者从单账号版本升级上来——旧 token 没有 `uid`，一律作废。清掉 localStorage 的 `yaonet_token` 重新登录。

**能打开页面但发消息没反应**
先看 `/api/version` 有没有返回。有返回说明路由通了，问题在模型侧：`wrangler tail` 看是 401（key 错）还是 404（Base URL 错）。

**`/api/chat` 返回 429**
额度用完了。管理员去「账户 → 管理员设置」看这个人的 `quota_tokens`：`0` 表示没分配，`-1` 表示不限。

**注册时提示需要邀请码**
当前是 `closed` 模式。管理员在设置里切 `approval` 或 `open`，或者发一个邀请码。

**Agent 一直提示要绑定 InstaBox**
这个人还没在「账户 → 自己的 InstaBox」里填 Key 和机器 ID。管理员也一样，得给自己填一份。

**Agent 报「未找到机器」**
账户里填的机器 ID 错了。注意是 `m_...` 的机器 id，不是机器名称。

**Agent 能跑命令但不截图**
`take_screenshot` 依赖沙箱的桌面环境。机器没装桌面就只能执行命令、读写文件。

**语音点不动 / 没声音**
TTS 走 Edge 的 WebSocket，某些网络会被拦。代码里有 Google 回退；两个都失败是网络问题，不是配置问题。

**朗读时把公式念成一堆符号**
朗读前会把 Markdown 剥成纯文本，LaTeX 会换成可读形式。仍有残留就把那段发出来。

**截图是黑的 / `see.py` 说 SEE_FAILED**
桌面没起，或 Chromium 不是 headed 模式跑在 `DISPLAY=:1` 上。沙箱里跑 `bash box/verify.sh` 定位，排查见 [docs/INSTABOX.md](docs/INSTABOX.md)。

**刷新后历史消息少了**
前端先读本地缓存再跟服务端对齐，正常会补齐。如果 D1 里确实没数据，检查 `[[d1_databases]]` 的 `binding` 必须叫 `DB`。

**改了代码部署了但页面没变**
Pages 有缓存。URL 加 `?cb=123` 验证是不是缓存；确认是新版就等缓存过期或在面板 Purge。

**模型列表里只有一项**
`AVAILABLE_MODELS` 没填，或只填了一个。

## 日常运维速查

```bash
# 实时日志（排错第一入口）
wrangler tail

# 看某张表
wrangler d1 execute ai-db --remote --command "SELECT id,username,role,status,quota_tokens FROM users"

# 手动把某人设成不限额度
wrangler d1 execute ai-db --remote --command "UPDATE users SET quota_tokens=-1 WHERE username='xxx'"

# 重新部署
cd worker && wrangler deploy --keep-vars
cd web && wrangler pages deploy . --project-name yaoai --branch main
```

`--keep-vars` 别省：它会保留面板上改过的变量，否则可能把 `[vars]` 覆盖回文件里的旧值。

## 安全须知

- `AUTH_SECRET` 必须自己生成。代码里的兜底值等于把 token 伪造权公开。
- 多用户隔离是**应用层**的：同库同 Worker，靠 `user_id` 过滤。拿到 D1 凭证的人能看到所有数据。
- 用户自带的 Key 用 `AUTH_SECRET` 派生密钥加密。**换 `AUTH_SECRET` 会让这些 Key 全部失效**，这是一次性代价。
- `DIAG_TOKEN` 不配就是关闭。要用就临时开、用完删。
- 仓库里没有任何真实密钥。所有密钥走 `wrangler secret`，不要提交进 git。
- Agent 的 `shell` 工具能执行任意命令——它跑在沙箱里，不是你的服务器上。别把沙箱凭据给不信任的人。

## 想了解内部实现

部署和配置看完就够了。想改代码、想知道事件协议与缓存策略为什么这么设计，看 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)；逐步部署与排错看 [docs/DEPLOY.md](docs/DEPLOY.md)；沙箱原理与排查看 [docs/INSTABOX.md](docs/INSTABOX.md)。

## License

[AGPL-3.0](LICENSE) © 2026 yaoyao

---

## 本地客户端（`cli/`）

`cli/` 是一个本机运行的程序：模型在云端决策，**文件和命令在你自己机器上执行**，不在服务端跑。它有两种界面，默认是浏览器控制台。

### 浏览器控制台（默认）

```bash
yaonet                 # 起本机服务并打开控制台（首次自动扫码授权）
yaonet --port 50000    # 指定端口（默认 49374，Windows 28894，占用会自动往后试）
yaonet --host 0.0.0.0  # 让局域网或手机访问
yaonet --no-open       # 只起服务，不自动开浏览器
yaonet --tui           # 回到终端界面
yaonet logout          # 清除本地令牌
```

启动后终端会打印一个带 `?k=` 的一次性配对链接和二维码。浏览器打开该链接后，服务端把 `k` 换成 HttpOnly cookie（`yc`），之后刷新页面不用再带 `k`；没有 cookie 直接访问只会看到 401 门页，所以同局域网的别人进不来。

令牌只存在本机进程内存里，不下发浏览器；页面只和 `127.0.0.1` 同源通信，由本机服务代理上游请求，不需要给 Worker 配 CORS。

界面上有的东西：会话列表与本地历史、流式输出、思考过程折叠、工具调用卡（展开看输入输出）、三档权限切换、执行前的确认弹窗（允许／本会话不再问／拒绝）、停止按钮（直接掐掉上游请求）。会话存在 `~/.yaonet/sessions/`，重启后还在。

### 终端界面（`--tui`）

```bash
yaonet --tui           # 对话界面（首次自动扫码授权）
yaonet --model X       # 临时换模型
yaonet --yolo          # 全放行启动
```

首次运行终端里画二维码，手机扫一下、在授权页点确认，这台机器就登录了；令牌存在 `~/.yaonet/cli.json`，30 天有效。

权限分三档，界面里 `Ctrl+P` 随时切：**严格**（每步都问）／**危险才问**（默认，读和搜索自动、写和命令要问）／**全放行**。执行前会原样显示命令，`y` 允许、`n` 拒绝、`a` 本会话内该工具不再问。

内置工具（两种界面通用）：`read_file` `write_file` `edit_file` `list_dir` `glob` `grep` `run_shell`，全部本机执行，`run_shell` 单条超时 120 秒。

打 tag 或手动触发 `build-client` 会在 Actions 里编出四个产物：Linux amd64/arm64、Windows amd64/arm64，都是单文件免运行时。

服务端为此新增了 `/api/cli/device`、`/api/cli/authorize`、`/api/cli/approve`、`/api/cli/poll`、`/api/cli/chat` 五个端点：前四个做设备授权，最后一个把客户端给的 tools 透传给模型，工具由客户端执行。
