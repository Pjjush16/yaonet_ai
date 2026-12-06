<p align="center">
  <img src="assets/banner.png" alt="YAONET AI" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-2ed3a6?style=flat-square" alt="License"></a>
  <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020?style=flat-square" alt="Cloudflare">
  <img src="https://img.shields.io/badge/agent-7%20tools-555?style=flat-square" alt="7 tools">
</p>

<p align="center">
  自托管的 AI 对话 + Agent。一个单文件前端、一个 Cloudflare Worker，不养服务器。<br>
  下面这份文档只干一件事：<b>让你在 20 分钟内把它跑起来</b>。
</p>

---

## 目录

- [它能做什么](#它能做什么)
- [部署前准备](#部署前准备)
- [四步跑起来](#四步跑起来)
- [环境变量完全指南](#环境变量完全指南)
- [多用户与额度](#多用户与额度)
- [部署后自检](#部署后自检)
- [常见问题](#常见问题)
- [安全须知](#安全须知)

<table>
<tr>
<td width="50%"><img src="assets/screenshot-chat.png" alt="对话与执行步骤"></td>
<td width="50%"><img src="assets/screenshot-drawer.png" alt="执行过程抽屉"></td>
</tr>
<tr>
<td align="center"><sub>正文与执行步骤按真实顺序交错</sub></td>
<td align="center"><sub>抽屉里是完整执行时间线</sub></td>
</tr>
</table>

## 它能做什么

| 能力 | 需不需要额外配置 |
| --- | --- |
| 流式对话、多模型切换、图片输入、Markdown | 只需要一个模型 API |
| 历史记录、多会话、本地缓存、断网不白屏 | 只需要 D1 |
| 语音朗读（Edge TTS，Google 兜底） | **不用配**，开箱可用 |
| Agent 执行命令、读写文件、操作浏览器、截图 | 需要 InstaBox 沙箱凭据 |
| Agent 长任务断线续跑（关页面也继续） | 需要 Workflows + `RESUME_BASE_URL` |
| 联网搜索 | 可选，配了 AnySearch 更好，不配也能用 |

## 部署前准备

三样东西，缺一个都跑不起来：

1. **Cloudflare 账号**，开通 Workers、Pages、D1。想用长任务再开 Workflows。
2. **一个 OpenAI 兼容的模型服务**。可以是云 API（NVIDIA NIM / DeepSeek / 硅基流动 / OpenAI…），也可以是自己跑的 vLLM、Ollama（带 OpenAI 兼容层）。你需要拿到它的 **Base URL**、**API Key**、**模型 id** 三样。
3. **Node.js 18+**，只用来跑 `wrangler`。

```bash
npm i -g wrangler
wrangler login
```

可选：想用 Agent 的执行能力，再准备一个 [InstaBox](https://instabox.sh) 账号（拿 API Key 和机器 ID）。

## 四步跑起来

### 第 1 步：建数据库

```bash
wrangler d1 create ai-db
```

输出里有一行 `database_id = "xxxxxxxx-xxxx-..."`，**复制下来**，下一步要用。

表结构不用管，Worker 第一次被访问时会自己建。

### 第 2 步：填配置

```bash
cd worker
cp wrangler.toml.example wrangler.toml
```

打开 `wrangler.toml`，改这四行（其余先不动）：

```toml
[vars]
AI_BASE_URL = "https://integrate.api.nvidia.com/v1"   # 你的模型服务根地址，结尾带 /v1
AI_MODEL = "your-model-id"                             # 模型 id
LOGIN_USERNAME = "your-name"                           # 你自己定的登录名
RESUME_BASE_URL = "https://ai.example.com"             # 你的站点根地址，结尾不带斜杠，暂时不知道就留占位

[[d1_databases]]
binding = "DB"
database_name = "ai-db"
database_id = "<第 1 步复制的 id>"
```

### 第 3 步：写密钥

```bash
wrangler secret put AI_API_KEY       # 模型服务的 key
wrangler secret put AUTH_SECRET      # 自己生成：openssl rand -hex 32
wrangler secret put LOGIN_PASSWORD   # 你自己定的登录密码
```

想用 Agent 的话再加一条（没有可以跳过，但 Agent 就只能聊天不能干活）：

```bash
wrangler secret put INSTABOX_API_KEY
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

回到 Cloudflare 面板，做两件事：

1. 给 Pages 项目 `yaoai` 绑定域名，比如 `ai.example.com`
2. 在同一个域名下加一条 Worker 路由：`ai.example.com/api/*` → 选你刚部署的 Worker

顺序必须是「`/api/*` 走 Worker，其余走 Pages」。做完访问 `https://ai.example.com`，能看到登录页就成功了。

到这里对话已经可用。想让 Agent 真正能执行命令、操作浏览器，再往下走一步。

### 第 5 步（可选）：准备沙箱

Agent 的所有执行动作都发生在一台 InstaBox 沙箱里。要两台东西：**API Key** 和 **Machine ID**。

```bash
# 1. 把仓库里的 box/ 目录传到沙箱，然后在沙箱里执行
bash box/bootstrap.sh

# 2. 回到本地，把凭据写进 Worker
wrangler secret put INSTABOX_API_KEY       # InstaBox 面板里创建
```

`INSTABOX_MACHINE_ID` 写进 `wrangler.toml` 的 `[vars]`，值形如 `m_xxxx`（在面板机器列表或沙箱里的 `~/MACHINE.md` 找）。

然后在沙箱里跑一次自检，五项全过就说明执行环境可用：

```bash
bash box/verify.sh
```

`bootstrap.sh` 装了什么、`see.py` / `webclick.py` / `browser.sh` 各自负责什么、CDP 起不来怎么查，全在 **[docs/INSTABOX.md](docs/INSTABOX.md)**。

## 环境变量完全指南

分成五组。**打 ★ 的是不填就跑不起来**，其余按需。

### 一、模型（决定 AI 聪不聪明）

| 变量 | 必填 | 是什么 / 从哪获取 | 示例 |
| --- | --- | --- | --- |
| `AI_API_KEY` | ★ | 模型服务的密钥。在服务商控制台的 API Keys 页面创建；自建 vLLM / Ollama 时随便填一个非空字符串 | `sk-abc123...` |
| `AI_BASE_URL` | ★ | 模型服务的 **根地址**，必须以 `/v1` 结尾——代码会自动拼 `/chat/completions`。在服务商文档里找 "Base URL"，别把完整的 `/chat/completions` 地址填进来 | `https://integrate.api.nvidia.com/v1`<br>`https://api.deepseek.com/v1` |
| `AI_MODEL` | ★ | 模型 id，要和 Base URL 那边的服务对得上。不确定就 `curl $AI_BASE_URL/models -H "Authorization: Bearer $KEY"` 看列表 | `deepseek-chat` |
| `AVAILABLE_MODELS` | | 逗号分隔的模型列表。填了多个，前端右上角会出现切换器；不填就只有 `AI_MODEL` 一个 | `m1,m2,m3` |
| `MAX_OUTPUT_TOKENS` | | 单次回复输出上限，默认 `65535`，最小 `1024`。上游报 `max_tokens too large` 时代码会自动对半退让，一般不用改 | `32768` |

> 常见坑：Base URL 少写 `/v1`，或者写成了 `.../v1/chat/completions`，都会 404。

### 二、登录与安全（决定谁能进来）

| 变量 | 必填 | 是什么 / 从哪获取 | 示例 |
| --- | --- | --- | --- |
| `AUTH_SECRET` | ★ | 签发登录 token 的 HMAC 密钥。**自己生成**，别用代码里的兜底值：`openssl rand -hex 32` | 64 位十六进制串 |
| `LOGIN_USERNAME` | ★ | 首个管理员的登录名，写在 `wrangler.toml` 的 `[vars]` 里。**只在第一次启动时用一次**：它会以管理员身份写进 `users` 表，之后改这里不再影响已有账号 | `yaoyao` |
| `LOGIN_PASSWORD` | ★ | 首个管理员的密码，用 `wrangler secret put` 存。同样只在建库时生效，之后请在「账户」里改 | 自己定 |
| `DEFAULT_USER_QUOTA` | | 自助注册用户的默认月度 token 额度（未经管理员单独设置时生效）。`-1` 表示不限，`0` 表示不给额度。默认 200000 | `200000` |
| `DIAG_TOKEN` | | 诊断接口 `/api/diag/*` 的令牌，请求时放在 `x-diag-token` 头里。**不填这组接口直接关闭（403）**，建议关着 | `openssl rand -hex 16` |

### 三、Agent 沙箱（决定它能不能干活）

| 变量 | 必填 | 是什么 / 从哪获取 | 示例 |
| --- | --- | --- | --- |
| `INSTABOX_API_KEY` | 用 Agent 则★ | InstaBox 的 API Key，登录 [instabox.sh](https://instabox.sh) 面板创建。接口地址固定为 `https://api.instabox.sh/v1`。**准备步骤见 [docs/INSTABOX.md](docs/INSTABOX.md)** | `ib_...` |
| `INSTABOX_MACHINE_ID` | 用 Agent 则★ | 你要操作的那台沙箱机器的 ID，在 InstaBox 面板的机器列表里复制。不填会报「未找到机器」 | `m_xxxx` |
| `INSTABOX_LEASE_TTL` | | 沙箱租约时长（秒）。留空用默认值，一般不用改 | `1800` |
| `RESUME_BASE_URL` | 用长任务则★ | Workflow 续跑时回调自己的地址，填你的站点根，**结尾不要带斜杠** | `https://ai.example.com` |
| `RESUME_TOKEN` | | 续跑接口内部令牌。不填会自动回落到 `AUTH_SECRET`，单机自用一般不用单独设 | 随机串 |

> 没有 Sandbox 凭据时，Agent 模式仍然可用，只是 `shell` / 文件 / 浏览器类工具会失败，等于只会聊天。

### 四、联网搜索（可选）

| 变量 | 必填 | 是什么 / 从哪获取 | 示例 |
| --- | --- | --- | --- |
| `ANYSEARCH_KEY` | | AnySearch 的 key，注册后在控制台拿。**不填也能搜**，会走默认抓取链路（Firecrawl / Bing），只是稳定性差一点 | `as_...` |
| `ANYSEARCH_API_KEY` | | 同上，历史兼容的名字，两者填一个就行 | — |

### 五、不用配的（省得你找）

- **语音朗读**：内置 Edge TTS，失败自动回退 Google TTS，**不需要任何 key**。
- **前端接口地址**：前后端同域，前端自动请求 `/api/*`，没有 `API_URL` 这种变量。
- **数据库表**：不用手写 SQL，首次请求自动建表。
- **CORS**：同域部署不需要配。

## 多用户与额度

一个实例可以给多个人用。第一版是单账号共享口令，现在换成了真正的用户表：

- `users` 表存 `id / username / pass_hash / role / status`
- 密码用 **PBKDF2-SHA256（100,000 轮）**，WebCrypto 原生实现，不引第三方库
- `sessions`、`messages`、`agent_runs` 都有 `user_id`，查询一律按人过滤，A 看不到 B 的会话
- 首次启动时，`LOGIN_USERNAME` / `LOGIN_PASSWORD` 会被写成管理员，**历史会话自动归到这个管理员名下**

### 三种注册方式（管理员在「设置 → 注册方式」里切换）

| 模式 | 行为 | 适合 |
| --- | --- | --- |
| 仅邀请码 `closed` | 不开放注册，必须输入管理员生成的一次性邀请码，注册即可用 | 内测、小范围 |
| 自由注册 + 审批 `approval` | 谁都能提交，进入待审核队列，管理员批准后才有额度 | 家庭、小团队 |
| 自由注册 `open` | 提交即用，自动拿到默认额度 | 放开运营 |

邀请码在同一个面板里生成，可选有效期（默认 30 天），一次性使用，用过即作废。

### 额度怎么算

- 每用户两个上限：`quota_tokens`（月度 token）与 `quota_requests`（月度请求次数），任一为 `0` 表示不启用该维度，`quota_tokens = -1` 表示完全不限
- 上游流式接口默认不返回 `usage`，所以用量按字符数估算（≈0.6 token/字符），足够用于限额，不适合做精确计费
- 超出上限时 `/api/chat` 直接返回 `429`，正文说明「本月额度已用完（已用 / 上限）」，下月 1 日按 UTC 重置
- 管理员可以在面板里逐个改额度、停用、启用、重置当月用量

### 用户自带 Key（BYOK）

每个用户可以在「账户」里填自己的模型 Key、Base URL、模型名，以及自己的 InstaBox Key 和机器 ID：

- 填了模型 Key，这个用户的请求就打到**他自己的上游**，不占平台额度，我们只记账不拦截
- 填了 InstaBox Key，Agent 工具就跑在**他自己那台机器**上，和别人的沙箱完全隔离
- 两把 Key 都用 **AES-GCM** 加密后存 D1，密钥由 `AUTH_SECRET` 派生；接口只回显后四位，前端拿不到明文

`AUTH_SECRET` 一旦更换，已保存的用户 Key 会解不开（表现为「已配置」但无效），需要用户重新填一次。

## 部署后自检

三条命令，逐条对：

```bash
# 1. 前端和路由是否通（应返回 HTML）
curl -s -o /dev/null -w "%{http_code}\n" https://ai.example.com/

# 2. 后端是否活着（应返回 {"version":"..."}）
curl -s https://ai.example.com/api/version

# 3. 诊断接口（配了 DIAG_TOKEN 才有；应返回提示词长度与路由列表）
curl -s -H "x-diag-token: $DIAG_TOKEN" https://ai.example.com/api/diag/prompt
```

第 2 条 404 → Worker 路由没配好；第 2 条 500 → 多半是 `AI_BASE_URL` / D1 绑定填错，用 `wrangler tail` 看日志。

然后浏览器打开首页，用 `LOGIN_USERNAME` / `LOGIN_PASSWORD` 登录，随便问一句。能流式吐字就说明模型链路通了。

## 常见问题

**登录后马上掉线 / 一直 401**
`AUTH_SECRET` 改过，旧 token 全部失效。清掉浏览器 localStorage 里的 `yaonet_token` 重新登录。

**能打开页面但发消息没反应**
先看 `/api/version` 是否有返回。有返回说明路由通了，问题在模型侧：`wrangler tail` 看是不是 401（key 错）或 404（Base URL 错）。

**Agent 一直提示要绑定 InstaBox**
没配 `INSTABOX_API_KEY` / `INSTABOX_MACHINE_ID`。这两个配好并重新 `wrangler deploy` 后才会出现沙箱工具。

**Agent 报「未找到机器」**
`INSTABOX_MACHINE_ID` 没配或配错。注意它是机器 id（`m_...`），不是机器名称。改完重新 `wrangler deploy`。

**Agent 能跑命令但不截图**
`take_screenshot` 依赖沙箱的桌面环境。机器没装桌面就只能执行命令、读写文件。

**语音点不动 / 没声音**
TTS 走 Edge 的 WebSocket，某些网络环境会被拦。代码里有 Google 回退；两个都失败就是网络问题，不是配置问题。

**截图是黑的 / `see.py` 说 SEE_FAILED**
桌面没起，或 Chromium 不是 headed 模式跑在 `DISPLAY=:1` 上。在沙箱里跑 `bash box/verify.sh` 定位，排查步骤见 [docs/INSTABOX.md](docs/INSTABOX.md)。

**刷新后历史消息少了**
前端先读本地缓存再对齐服务端，正常情况下会补齐。如果 D1 里确实没数据，检查 `[[d1_databases]]` 的 `binding` 必须叫 `DB`。

**改了代码部署了但页面没变**
Pages 有缓存。给 URL 加 `?cb=123` 验证是不是缓存；确认是新版后等缓存过期或在面板 Purge。线上文件和本地文件差两行是 Cloudflare 注入的脚本，正常。

**模型列表里只有一项**
`AVAILABLE_MODELS` 没填，或只填了一个。填多个（逗号分隔）且都在同一 Base URL 下可用才会出现切换器。

## 安全须知

- `AUTH_SECRET` 必须自己设。代码里有兜底值，但兜底值意味着别人也能伪造 token。
- 这是一个**单人使用**的项目：没有用户表、没有配额、没有审计。要开放给别人用，请自己加。
- `DIAG_TOKEN` 不配就等于关闭诊断接口，建议保持关闭；要用时临时开、用完删。
- 仓库里没有任何真实密钥。你填的所有值都应该走 `wrangler secret`，不要提交进 git。

## 想了解内部实现

部署和配置看完就够了。想改代码、想知道事件协议与缓存策略为什么这么设计，看 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)；逐步部署与排错细节看 [docs/DEPLOY.md](docs/DEPLOY.md)；沙箱准备与界面工具的原理、排查看 [docs/INSTABOX.md](docs/INSTABOX.md)。

## License

[AGPL-3.0](LICENSE) © 2026 yaoyao
