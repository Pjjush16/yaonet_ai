<p align="center">
  <img src="assets/banner.png" alt="YAONET AI" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-2ed3a6?style=flat-square" alt="License"></a>
  <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020?style=flat-square" alt="Cloudflare">
  <img src="https://img.shields.io/badge/frontend-single%20file-2ed3a6?style=flat-square" alt="single file">
  <img src="https://img.shields.io/badge/agent-7%20tools-555?style=flat-square" alt="7 tools">
</p>

<p align="center">
  一个自托管的 AI 聊天前端 + 能真正干活的 Agent 后端。<br>
  前端是一个 HTML 文件，后端是一个 Cloudflare Worker，中间没有构建、没有容器、没有服务器要养。
</p>

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#架构">架构</a> ·
  <a href="#agent-模式">Agent</a> ·
  <a href="docs/ARCHITECTURE.md">设计文档</a> ·
  <a href="docs/DEPLOY.md">部署手册</a>
</p>

---

## 这是什么

我不想要一个"套壳聊天页"，也不想为了跑一个对话界面去维护 Node 服务、数据库和反向代理。所以这个项目只有两块：

- **`web/index.html`** —— 全部前端。3700 行，内联 CSS/JS，无 npm、无构建。改一行，传上去，刷新就是新版本。
- **`worker/index.js`** —— 全部后端。对话、鉴权、Agent 编排、事件流、语音合成，全在一个 Worker 里，数据落在 D1。

它的重点不是"能聊天"，而是**能干活**：Agent 可以在云端 Linux 沙箱里执行命令、读写文件、操作浏览器、截图，任务长了交给 Workflow 续跑，你关掉页面、换台设备回来，时间线还在。

<table>
<tr>
<td width="50%"><img src="assets/screenshot-chat.png" alt="对话与执行步骤"></td>
<td width="50%"><img src="assets/screenshot-drawer.png" alt="执行过程抽屉"></td>
</tr>
<tr>
<td align="center"><sub>正文与执行步骤按真实发生顺序交错，失败的那一步单独标红</sub></td>
<td align="center"><sub>抽屉里是完整时间线：思考、命令、返回，逐条可展开</sub></td>
</tr>
</table>

## 功能

**对话**

- SSE 流式输出，收到一段画一段，不做假进度
- 多模型切换，接口按 OpenAI Chat Completions 兼容
- 图片输入、截图回看、Markdown 与代码高亮
- 语音朗读（TTS）与浏览器端语音输入
- 历史分页 + IndexedDB 本地缓存：刷新先出缓存，再和服务端对齐，弱网不白屏

**Agent 模式**

- 七个工具：`shell`、`read_file`、`write_file`、`computer`、`take_screenshot`、`web_search`、`wait`
- 一条消息里可以是「说一句 → 跑命令 → 说一句」，顺序由 `blocks` 保存，不靠前端猜
- 执行步骤可点开抽屉，逐条看参数、返回、耗时、失败原因
- 长任务交给 Workflow：断线、切后台、换设备，回来还能接着看
- 任务先分类再动手：内容题直接答、机器内部题走 shell、必须看界面才动浏览器

**工程上**

- `/api/version` 暴露构建号，前端发现版本变了就自动换版，不用手动清缓存
- `/api/diag/prompt` 输出提示词指纹，用来确认线上跑的到底是哪一版
- 一套事件协议同时支撑实时流、断线重连、历史回放

## 架构

```mermaid
flowchart LR
    U[浏览器 / 手机] -->|HTTPS| P[Pages<br/>单文件前端]
    P -->|/api/*| W[Worker<br/>对话 / 鉴权 / Agent]
    W -->|SSE| P
    W --> D[(D1<br/>sessions / messages / events)]
    W --> WF[Workflows<br/>agent-run / agent-wait]
    WF -->|续跑回调| W
    W -->|工具调用| S[云端沙箱<br/>shell / 文件 / 桌面]
    W -->|web_search| X[抓取与搜索接口]
    W -->|流式请求| M[OpenAI 兼容模型 API]
```

一次请求的路径：

1. 前端 `POST /api/chat`，带会话 id 与消息；Worker 用 `AUTH_SECRET` 签发的 token 校验身份。
2. 用户消息先落库，再向模型发起流式请求，边收边通过 SSE 推给前端。
3. 模型要调工具时，Worker 执行工具、写事件（带 `seq` 与 `callId`）、继续下一轮，直到给出最终答复。
4. 断线后前端用 `/api/agent/events?seq=` 从断点续上，事件幂等，不重复也不漏。
5. 结束时把事件折叠成 `blocks` 存进消息表，历史渲染不需要回放事件。

细节与取舍见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 目录

```
.
├── worker/
│   ├── index.js                 # 后端全部逻辑（对话、鉴权、Agent、TTS、诊断）
│   └── wrangler.toml.example
├── web/
│   ├── index.html               # 前端全部逻辑（178 KB / 3706 行）
│   ├── favicon.ico
│   └── apple-touch-icon.png
├── docs/
│   ├── ARCHITECTURE.md
│   └── DEPLOY.md
├── assets/                      # README 用图
├── LICENSE                      # AGPL-3.0
└── NOTICE
```

## 快速开始

### 0. 前置

- Cloudflare 账号（Workers + Pages + D1 + Workflows）
- Node.js 18+，只为跑 `wrangler`
- 一个 OpenAI 兼容的模型服务（自建 vLLM、各家云 API 都行）

```bash
npm i -g wrangler
wrangler login
```

### 1. 建库

```bash
wrangler d1 create ai-db
# 把返回的 database_id 填进 worker/wrangler.toml
```

表结构由 Worker 首次请求时自动创建（`sessions` / `messages` / 事件表），不用手动跑 SQL。

### 2. 部署 Worker

```bash
cd worker
cp wrangler.toml.example wrangler.toml
```

改 `[vars]`：

```toml
AI_BASE_URL = "https://api.example.com/v1"
AI_MODEL = "your-model-id"
LOGIN_USERNAME = "your-name"
RESUME_BASE_URL = "https://ai.example.com"   # Workflow 续跑回调自己
```

配密钥：

```bash
wrangler secret put AI_API_KEY       # 模型服务 key
wrangler secret put AUTH_SECRET      # 登录 token 签名密钥，随便一串长随机串
wrangler secret put LOGIN_PASSWORD
wrangler secret put DIAG_TOKEN       # 可选，诊断接口通行证
wrangler secret put INSTABOX_API_KEY # 可选，没有它 Agent 只能做纯文本工具
wrangler deploy
```

自检：

```bash
curl -s https://ai.example.com/api/version
curl -s -H "x-diag-token: $DIAG_TOKEN" https://ai.example.com/api/diag/prompt
```

### 3. 部署前端

```bash
cd web
wrangler pages project create yaoai
wrangler pages deploy . --project-name yaoai --branch main
```

### 4. 接上路由

在 Cloudflare 面板：

1. `ai.example.com` 绑定 Pages 项目
2. 同域添加 Worker 路由 `ai.example.com/api/*` → 你的 Worker

`/api/*` 必须优先命中 Worker，其余走 Pages。后端跟前端同域，前端不需要配接口地址。

完整步骤与排错见 [docs/DEPLOY.md](docs/DEPLOY.md)。

## 环境变量

★ 为必填。

| 变量 | 类型 | 说明 |
| --- | --- | --- |
| ★ `AI_API_KEY` | Secret | 模型服务 key |
| ★ `AI_BASE_URL` | Var | 兼容 OpenAI 的 base URL |
| ★ `AI_MODEL` | Var | 默认模型 id |
| `AVAILABLE_MODELS` | Var | 逗号分隔；多于一个时前端出现切换器 |
| ★ `AUTH_SECRET` | Secret | 登录 token 签名密钥 |
| ★ `LOGIN_USERNAME` / `LOGIN_PASSWORD` | Var / Secret | 站点登录账号 |
| `DIAG_TOKEN` | Secret | `/api/diag/*` 的请求头令牌，不设则关闭该组接口 |
| `MAX_OUTPUT_TOKENS` | Var | 单次回复输出上限 |
| `RESUME_BASE_URL` | Var | Workflow 续跑时回调的站点根地址 |
| `RESUME_TOKEN` | Secret | 续跑接口内部令牌，默认回落到 `AUTH_SECRET` |
| `INSTABOX_API_KEY` / `INSTABOX_MACHINE_ID` | Secret | Agent 沙箱凭据 |
| `INSTABOX_LEASE_TTL` | Var | 沙箱租约时长（秒） |
| `ANYSEARCH_KEY` / `ANYSEARCH_API_KEY` | Secret | `web_search` 的可选上游，不配则走默认抓取链路 |

## API

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| POST | `/api/login` | 账号密码换 token |
| GET | `/api/me` | 当前登录用户 |
| GET | `/api/models` | 可用模型列表 |
| GET / POST / DELETE | `/api/sessions` | 会话增删查 |
| GET | `/api/messages/sync` | 增量同步（带 digest，对不上回全量） |
| GET | `/api/messages/page` | 往前翻历史 |
| POST | `/api/chat` | 对话主入口（SSE） |
| POST | `/api/chat/cancel` | 中断当前生成 |
| POST | `/api/agent/run` | 启动 Agent 任务 |
| GET | `/api/agent/events` | 按 `seq` 拉事件，断线续传 |
| GET | `/api/agent/status` | 任务状态 |
| POST | `/api/agent/resume` | 续跑（Workflow 回调） |
| POST | `/api/tts` | 文本转语音 |
| GET | `/api/version` | 构建号 |

## Agent 模式

三个刻意的设计，都是踩坑之后改出来的：

**一、先分类，再动手。**
早期把"运行时巡检"写成强制前置，结果模型对任何问题都先截屏——连"这个报错什么意思"都要看一眼桌面。现在先判类型：内容题直接答，机器内部题走 shell，必须看界面才用浏览器，混合题拆开做。默认路径不碰屏幕。

**二、工具结果是事件，不是普通消息。**
工具调用、返回、失败都进事件表，带自增 `seq` 与 `callId`。前端渲染、断线续传、历史回放用的是同一份数据，所以刷新之后时间线不会重排，也不会出现"第 27 步点击了 96,426 但显示未执行"这种自相矛盾。

**三、CLI 有天花板，该升级就升级。**
shell 拿不到 JS 渲染后的 DOM，过不了登录、验证码、需要点击才出数据的页面。这类场景直接切到浏览器，别在命令行里硬啃——这也是提示词里明确写给模型的一条。

## 安全

- 密钥全部走 `wrangler secret`，仓库里没有任何真实 key、token、数据库 id、邮箱
- 登录用 `AUTH_SECRET` 签发 token，前端只存 localStorage，不做"记住密码"
- 诊断接口默认需要 `DIAG_TOKEN`，不配置时整组关闭
- 这是给自己用的项目，不是多租户 SaaS：没有用户体系、没有配额、没有审计日志。要开放给他人使用，请自己补

## 已知限制

- 前端是单文件：改起来爽，但没类型检查、没组件复用。继续长下去应该先拆模块
- 没有测试。改核心逻辑前先用 `/api/diag/*` 对一遍线上行为
- Agent 依赖外部沙箱服务；没有沙箱时，`shell` / `computer` / 文件类工具不可用
- 语音识别走浏览器原生能力，Safari 上体验一般

## 致谢与第三方

- 模型推理由你配置的 OpenAI 兼容服务提供
- Agent 的云端沙箱能力依赖 [InstaBox](https://instabox.sh)（第三方商业服务，凭据自备）
- `web_search` 的抓取链路调用 Firecrawl / AnySearch / Bing 的公开接口，结果版权归各来源
- 运行平台为 Cloudflare Workers / Pages / D1 / Workflows

完整清单见 [NOTICE](NOTICE)。

## License

[AGPL-3.0](LICENSE) © 2026 yaoyao

你可以自由使用、修改、分发；如果把它改成对外提供的网络服务，需要同样以 AGPL-3.0 开放源码。
