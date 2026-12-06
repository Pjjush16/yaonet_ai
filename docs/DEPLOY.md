# 部署手册

假设域名 `example.com`，前端在 `ai.example.com`，接口同域 `/api/*`。本文只覆盖本项目（对话 + Agent），不涉及同账号下的其它服务。

## 0. 准备

```bash
npm i -g wrangler
wrangler login
wrangler whoami        # 确认账号
```

需要的能力：Workers、Pages、D1、Workflows（Workflows 目前需要账号已开通）。

## 1. D1

```bash
wrangler d1 create ai-db
```

输出里的 `database_id` 填进 `worker/wrangler.toml`。表结构由 Worker 在首次请求时自动创建，无需手动执行 SQL；如果你想自己建，参考 `docs/ARCHITECTURE.md` 的数据模型。

## 2. 核心 Worker

```bash
cd worker
cp wrangler.toml.example wrangler.toml
```

改三处：`name`（Worker 名）、`database_id`、`[vars]` 里的 `AI_BASE_URL` / `AI_MODEL` / `LOGIN_USERNAME` / `AVAILABLE_MODELS`。

密钥：

```bash
wrangler secret put AI_API_KEY
wrangler secret put AUTH_SECRET
wrangler secret put LOGIN_PASSWORD
wrangler secret put DIAG_TOKEN          # 可选
```

Agent 沙箱**不需要任何环境变量**，凭据由每个用户在网页「账户 → 自己的 InstaBox」里填，见 [INSTABOX.md](INSTABOX.md)。

```bash
```

```bash
wrangler deploy
```

部署后先自检：

```bash
curl -s https://ai.example.com/api/version
curl -s -H "x-diag-token: $DIAG_TOKEN" https://ai.example.com/api/diag/prompt
```

第二个接口返回提示词长度、guard 标记与路由列表——用来确认线上跑的是不是你以为的那一版。

## 3. 前端 Pages

```bash
cd web
wrangler pages project create yaoai
wrangler pages deploy . --project-name yaoai --branch main --commit-dirty=true
```

Pages 会缓存静态资源，改完立刻访问可能还是旧的。要么带随机参数（`?cb=123`），要么等缓存过期，要么在面板里 Purge。

## 4. 域名与路由

在 Cloudflare 面板：

1. `ai.example.com` 绑定到 Pages 项目 `yaoai`（自定义域）
2. 同一域名下加 Worker 路由 `ai.example.com/api/*` → Worker `ai`

顺序很重要：`/api/*` 必须优先命中 Worker，其余走 Pages。配好后访问首页能打开、`/api/version` 有返回，就算通了。

## 5. 升级与回滚

```bash
# 升级：改文件 → deploy → 看 /api/version 是否变化
wrangler deploy

# 回滚
wrangler rollback
```

Pages 回滚在面板的 Deployments 里选历史版本重新发布。

## 6. 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 首页能开，接口 404 | Worker 路由没配或顺序不对 | 检查 `ai.example.com/api/*` 是否指向 `ai` |
| 登录后立刻掉线 | `AUTH_SECRET` 变了 | 换密钥会让旧 token 全部失效，重新登录即可 |
| 刷新后看不到历史 | D1 绑定名不是 `DB` | `wrangler.toml` 里 binding 必须是 `DB` |
| Agent 一直提示要绑定沙箱 | 该用户没在「账户」里填自己的 InstaBox | 让他在账户面板填 Key 和机器 ID，保存即生效 |
| 页面改完还是旧的 | Pages/浏览器缓存 | 加 `?cb=` 或 purge |
| 线上文件比本地多两行 | Cloudflare 注入 | 正常现象，用 `/api/version` 判断版本 |
