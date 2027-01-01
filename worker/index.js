import { WorkflowEntrypoint } from 'cloudflare:workers';

/* ==================== Sec-MS-GEC v2（移植自 edge-tts 7.4） ==================== */
// Edge TTS DRM: Sec-MS-GEC v2 生成器（JS 移植，对齐 edge-tts 7.4.2 drm.py）
const M = 0xFFFFFFFF;
const imul = (a, b) => Math.imul(a, b) >>> 0;
const rol16 = v => (((v >>> 0) << 16) | ((v >>> 0) >>> 16)) >>> 0;

const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const WIN_EPOCH = 11644473600;

const SHA256_INITIAL = [0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19];
const SHA256_STATE = [0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A, 0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2];
const SHA256_SCHEDULE = [0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA, 0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6, 0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33, 0xD258B060, 0x72766564];

const K_STD = [
0x428A2F98,0x71374491,0xB5C0FBCF,0xE9B5DBA5,0x3956C25B,0x59F111F1,0x923F82A4,0xAB1C5ED5,
0xD807AA98,0x12835B01,0x243185BE,0x550C7DC3,0x72BE5D74,0x80DEB1FE,0x9BDC06A7,0xC19BF174,
0xE49B69C1,0xEFBE4786,0x0FC19DC6,0x240CA1CC,0x2DE92C6F,0x4A7484AA,0x5CB0A9DC,0x76F988DA,
0x983E5152,0xA831C66D,0xB00327C8,0xBF597FC7,0xC6E00BF3,0xD5A79147,0x06CA6351,0x14292967,
0x27B70A85,0x2E1B2138,0x4D2C6DFC,0x53380D13,0x650A7354,0x766A0ABB,0x81C2C92E,0x92722C85,
0xA2BFE8A1,0xA81A664B,0xC24B8B70,0xC76C51A3,0xD192E819,0xD6990624,0xF40E3585,0x106AA070,
0x19A4C116,0x1E376C08,0x2748774C,0x34B0BCB5,0x391C0CB3,0x4ED8AA4A,0x5B9CCA4F,0x682E6FF3,
0x748F82EE,0x78A5636F,0x84C87814,0x8CC70208,0x90BEFFFA,0xA4506CEB,0xBEF9A3F7,0xC67178F2];

const ADJ = 0xC9DC06A7;
const BLOCK_K = K_STD.slice(); BLOCK_K[14] = ADJ;
const SIGMA0_ADJ = 0x059C0B80;
const SIGMA1_ADJ = 0x000B92C0;

const COEF = [
[0xE82E91B1,0xB32700D0],[0x44DE24C6,0x88DFF51D],[0x3BEB65BC,0x29514038],[0xC89C5933,0xB328CBDF],
[0x8D1EC211,0xD405B4D5],[0x314EF5D5,0x26E55F3C],[0xE92491B1,0x607801C6],[0xF0A5B9D5,0x82B2C1FB],
[0x06064CF3,0xFA51A3DA],[0xDA79FA60,0x207CC464],[0xBED20560,0x3C3C74F3],[0x89F9C9F8,0xD2D14B61],
[0x35FA38C6,0xBB04A2C1],[0xCB49E3C6,0xC5626167]];
const CS64_FACTOR = 0x82893933;
const CS64_ADJ0 = 0xF2F90B1A;
const CS64_ADJ1 = 0x0B1A0000;

const rotr = (x, n) => (((x >>> n) | (x << (32 - n))) >>> 0);
const sigma0 = v => (((v >>> 7) ^ (v << 25) ^ (v >>> 18) ^ (v << 14) ^ (v >>> 3)) >>> 0);
const sigma1 = v => (((v >>> 17) ^ (v << 15) ^ (v >>> 19) ^ (v << 13) ^ (v >>> 10)) >>> 0);

function expandSchedule(words, firstWord) {
  for (let i = firstWord; i < 64; i++) {
    const x = words[i - 2], y = words[i - 15];
    const s1 = ((x >>> 17) ^ (x << 15) ^ (x >>> 19) ^ (x << 13) ^ (x >>> 10)) >>> 0;
    const s0 = ((y >>> 7) ^ (y << 25) ^ (y >>> 18) ^ (y << 14) ^ (y >>> 3)) >>> 0;
    words[i] = (s1 + words[i - 7] + s0 + words[i - 16]) >>> 0;
  }
}

function sha256Rounds(state, words, firstRound) {
  let [a, b, c, d, e, f, g, h] = state;
  const K = firstRound === 14 ? BLOCK_K : K_STD;
  for (let i = firstRound; i < 64; i++) {
    const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
    const ch = (e & f) ^ (~e & g);
    const t1 = (h + S1 + ch + K[i] + words[i]) >>> 0;
    const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (S0 + maj) >>> 0;
    h = g; g = f; f = e; e = (d + t1) >>> 0;
    d = c; c = b; b = a; a = (t1 + t2) >>> 0;
  }
  return [a, b, c, d, e, f, g, h];
}

function sha256Init(head) { // head = data[0:7]
  const words = new Array(64).fill(0);
  words[14] = 0; words[15] = 0;
  // words[0..13] = 0, words[14] = int(data[0:3], big)
  words[14] = ((head[0] << 16) | (head[1] << 8) | head[2]) >>> 0;
  words[15] = ((head[3] << 24) | (head[4] << 16) | (head[5] << 8) | head[6]) >>> 0;
  for (let index = 16; index < 30; index++) {
    let value = SHA256_SCHEDULE[index - 16];
    if (index - 2 >= 14) value += (index === 16 ? (sigma1(words[index - 2]) ^ SIGMA1_ADJ) : sigma1(words[index - 2]));
    if (index - 7 >= 14) value += words[index - 7];
    if (index - 15 >= 14) value += (index === 29 ? (sigma0(words[index - 15]) ^ SIGMA0_ADJ) : sigma0(words[index - 15]));
    words[index] = value >>> 0;
  }
  words[30] = (sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + ADJ - K_STD[14]) >>> 0;
  expandSchedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((x, i) => (x + working[i]) >>> 0);
}

function sha256Digest(data) { // Uint8Array, len >= 7
  const len = data.length;
  const length = 57 + len;
  const padLen = ((55 - length) % 64 + 64) % 64;
  const tail = [];
  for (let i = 7; i < len; i++) tail.push(data[i]);
  tail.push(0x80);
  for (let i = 0; i < padLen; i++) tail.push(0);
  const bits = length * 8;
  // 64 位大端，高 32 位
  const hi = Math.floor(bits / 4294967296);
  const lo = bits >>> 0;
  tail.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
  tail.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);

  let state = sha256Init(data.subarray(0, 7));
  for (let offset = 0; offset < tail.length; offset += 64) {
    const words = new Array(64).fill(0);
    for (let i = 0; i < 16; i++) {
      const p = offset + i * 4;
      words[i] = ((tail[p] << 24) | (tail[p + 1] << 16) | (tail[p + 2] << 8) | tail[p + 3]) >>> 0;
    }
    expandSchedule(words, 16);
    const working = sha256Rounds(state, words, 0);
    state = state.map((x, i) => (x + working[i]) >>> 0);
  }
  return state;
}

function le4Even(source) { // 带前导 0 字节后，小端 32 位词，奇数补 0
  const padded = Array.from(source);
  while (padded.length % 4 !== 0) padded.push(0);
  const words = [];
  for (let i = 0; i < padded.length; i += 4) {
    words.push((padded[i] | (padded[i + 1] << 8) | (padded[i + 2] << 16) | (padded[i + 3] << 24)) >>> 0);
  }
  if (words.length % 2 === 1) words.push(0);
  return words;
}

function cs64Digest(data, digest) { // digest = 8 u32 大端状态
  // Python: struct.unpack_from('<II', digest_bytes) —— 大端状态字需先按字节反序
  const keyA0 = (rev32(digest[0]) | 1) >>> 0, keyB0 = (rev32(digest[1]) | 1) >>> 0;
  const factors = [imul(keyA0, CS64_FACTOR), imul(keyB0, CS64_FACTOR)];
  const terms = [], offsets = [];
  for (let i = 0; i < COEF.length; i++) {
    terms.push(imul(COEF[i][0], factors[i % 2]));
    offsets.push(COEF[i][1] >>> 0);
  }
  const src = new Uint8Array(data.length + 1);
  src.set(data, 1);
  const words = le4Even(src);
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    let term = imul(word, index % 2 === 0 ? keyA0 : keyB0);
    let offset = imul(rol16(word), index % 2 === 0 ? 0xEF0569FB : 0xC31713DB);
    if (index === 0) {
      term = (term + imul(CS64_ADJ0, factors[0])) >>> 0;
      offset = (offset + CS64_ADJ1) >>> 0;
    }
    terms.push(term >>> 0);
    offsets.push(offset >>> 0);
  }
  let swapAcc = 0, swapLast = 0, state = 0, acc = 0;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i + 1];
    let t = rol16((offsets[i] + x) >>> 0);
    let q = imul(t, 0x76F50F34);
    swapAcc = (swapAcc + ((imul(rol16(q), 0xC3EFEA97) + q) >>> 0)) >>> 0;
    t = rol16((offsets[i + 1] + y) >>> 0);
    q = imul(t, 0x1881CE3C);
    swapLast = (imul(rol16(q), 0x35BD1EC9) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;
    state = (imul(state, keyA0) + x) >>> 0;
    state = imul(rol16(state), 0xCF98B111);
    state = imul(rol16(state), 0x87085B9F);
    state = imul(rol16(state), 0x12CEB96D);
    state = imul(rol16(state), 0x257E1D83);
    acc = (acc + state) >>> 0;
    t = (imul(state, keyB0) + y) >>> 0;
    t = imul(rol16(t), 0xA27416F5);
    t = imul(rol16(t), 0xD38396FF);
    state = imul(rol16(imul(rol16(t), 0x7C932B89)), 0xBFA49F69);
    acc = (acc + state) >>> 0;
  }
  return [(swapLast ^ state) >>> 0, (swapAcc ^ acc) >>> 0];
}

const hex8 = n => n.toString(16).toUpperCase().padStart(8, '0');
const rev32 = n => (((n & 0xFF) << 24) | ((n & 0xFF00) << 8) | ((n >>> 8) & 0xFF00) | ((n >>> 24) & 0xFF)) >>> 0;
const hexLE = n => [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, (n >>> 24) & 0xFF].map(b => b.toString(16).toUpperCase().padStart(2, '0')).join('');

function generateSecMsGec(unixTimestamp) {
  let ticks = unixTimestamp === undefined ? Date.now() / 1000 : unixTimestamp;
  ticks += WIN_EPOCH;
  ticks -= ticks % 300;
  ticks *= 1e9 / 100;           // 100ns tick
  const str = Math.round(ticks).toString() + TRUSTED_CLIENT_TOKEN;
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xFF;
  const digest = sha256Digest(bytes);
  const c = cs64Digest(bytes, digest);
  const cs64 = hexLE(c[0]) + hexLE(c[1]); // struct.pack('<II') 小端字节序
  const hex = digest.map(hex8).join('');
  return `${cs64}-${hex}`;
}

const SEC_MS_GEC_VERSION = "2-143.0.3650.75";


// @ts-nocheck
'use strict';

// Per-invocation 外部请求计数器：把每次 fetch 都数上（GUI 截图一次动作可能 2~3 个请求），
// 到点前主动刹车，避免撞上 Free 计划 50 个 subrequest 的硬墙。
let __fetchCount = 0;
const __rawFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = function (...a) { __fetchCount += 1; return __rawFetch(...a); };

const MAX_ROUNDS = Infinity; // 不设轮次上限，直到任务完成或被用户取消
// 单次 Worker invocation 的 subrequest 预算是硬上限（Free 50 / Paid 1000，超了直接抛
// "Too many subrequests by single Worker invocation"，连 AI 调用都会失败）。
// 所以按“每次工具执行 + 每轮 AI 请求各算 1 个”保守估算，主动留出余量。
const MAX_TOOL_EXECS_PER_RUN = 18;
const TOOL_BUDGET_WARN_AT = 12;
// Workflow 路径下每轮还会写 D1 事件（也占 subrequest），所以预算留得更宽裕些
const MAX_TOOL_EXECS_PER_WORKFLOW_RUN = 30;
const WORKFLOW_BUDGET_WARN_AT = 20;
// 超过这个秒数的“干等待”交给 Workflow：Workflow 的 step.sleep 可跨请求存活，
// Worker 被断开/回收也不影响计时；短等待仍走本地 setTimeout，避免烧 Workflow steps。
const DURABLE_WAIT_MIN_SECONDS = 30;
// Workflow 续跑时回调自己：优先用环境变量里的站点根地址，没配就退回当前请求的 origin。
// （写死域名会让别人部署出来的项目把续跑请求打到我的服务器上，早期版本就这么错过一次。）
const RESUME_PATH = '/api/agent/resume';
const resumeUrl = (env) => {
  const base = String((env && env.RESUME_BASE_URL) || '').replace(/\/+$/, '');
  if (!base) throw new Error('RESUME_BASE_URL 未配置，Workflow 无法回调自身');
  return base + RESUME_PATH;
};
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const activeRuns = new Map(); // sessionId -> AbortController，只由显式取消接口触发

// D1 免费版上限 500MB。这里留出富余：真实占用（messages + agent_events）到 450MB 触发清理，
// 清到 380MB 收手；total_bytes 只是 messages 的增量子数，超过 340MB 才开始做全表精确统计。
const STORAGE_CAP = 450 * 1024 * 1024;
const STORAGE_TARGET = 380 * 1024 * 1024;
const STORAGE_SOFT = 340 * 1024 * 1024;
// 最近 24 小时动过的会话不删：清理只吃掉真正没人看的老会话，不打断正在用的对话
const STORAGE_KEEP_MS = 24 * 60 * 60 * 1000;
// 每人最多留这么多个会话，超了在建新会话时按最久未用淘汰
const MAX_SESSIONS_PER_USER = 100;
// 运行事件只是「跑的时候给前端推进度」用的传输通道：内容已经写进消息 timeline，
// 所以 run 一结束就没用了。正常结束的 run 留 10 分钟够前端收尾，异常卡死的 run 留 24 小时兜底。
const EVENT_RETENTION_MS = 24 * 60 * 60 * 1000;
const EVENT_DONE_RETENTION_MS = 10 * 60 * 1000;
const MAX_IMAGE_COUNT = 3;
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TTS_TOKEN_TTL_MS = 30 * 60 * 1000;

// ==================== 工具定义 ====================

/* ==================== 工具说明书（按实际注入的工具动态生成） ==================== */
const TOOL_USAGE = {
  shell: '在云端 Linux 沙箱里跑命令。查进程/端口/日志/网络、批量列文件、curl 取网页源码、装包、处理文本——一次能查完的就写成一条命令（用 && 串联），不要拆成好几条。不产生截图。凡是“答案是一段输出”的任务都优先用它，不要为了看一眼去截屏。',
  read_file: '读文件全文。改文件前必须先读一遍，别盲写。超过几百行的文件先 grep 定位再读。',
  write_file: '整文件覆盖写入。只能覆盖自己的产物；写之前先 read_file 确认原文。',
  take_screenshot: '抓一张裸桌面原图。动作工具已经会自动回传截图，所以这个工具很少需要，别用来重复确认。',
  wait: '纯等待，不产生截图、不做任何操作。等页面加载、等动画、等命令生效、等接口响应时用它，禁止用 shell 的 sleep 冒充。',
  web_search: '联网搜实时信息（新闻、价格、天气、版本号、时效性事实）。返回标题+摘要+链接；需要正文再用 shell curl 抓具体页面。不需要联网的知识问题不要用它。',
  computer: '操作云端桌面（1920x1080，模型视图 1280x720）。只用于必须看界面或点控件的任务（网页、桌面应用、视觉确认）；能用 shell 拿到的事实不要用它。每个动作执行完都会自动回传一张操作后的新截图，带 128px 网格、红色编号框、洋红点击十字。看完就够，别再截一次。',
};
const ACTION_USAGE = {
  see: '截屏并标注编号，返回图。只在本轮还没有任何截图、或刚执行过 wait/shell 之后用。',
  screenshot: '同上，但只给裸图不标注。日常用 see。',
  zoom: '把某块区域放大看清楚（小字、图标、密集菜单）。先用它看清，再点。',
  click: '点一下。优先用 id（截图上的红编号，服务端按元素中心点，最准）；没有编号才用 x/y 像素（1280x720 视图坐标，服务端自动映射到 1920x1080）。',
  double_click: '双击，参数同 click。用于打开图标、进入文件夹。',
  right_click: '右键，参数同 click。用于呼出上下文菜单。',
  move: '只移动鼠标不点击，用于触发悬停菜单。',
  drag: '从 x,y 拖到 to_x,to_y。用于拖拽文件、滑块、排序。',
  type: '往已聚焦的输入框打字。打字前必须先 click 聚焦，否则字符会跑到别处。',
  key: '按组合键：ctrl+l 聚焦地址栏、Return 回车、Escape 关弹窗、alt+Tab 切窗口、ctrl+c/v 复制粘贴。',
  scroll: '滚动页面或列表，direction + amount。',
  wait: '在桌面动作序列里插入等待（等价于 wait 工具）。',
  domclick: '网页内部的精确点击（首选）：按元素文字 text 或 CSS selector 命中，由浏览器算元素中心再点，不受分辨率和缩放影响。文字不确定或重名多就配 index 取第几个。',
  domfind: '只定位不点击，用来确认元素到底在哪、文字是什么。',
  domlist: '列出当前页面所有可点元素的真实文字和坐标，用来代替瞎猜按钮文字。',
};

function buildToolCatalog(tools) {
  if (!Array.isArray(tools) || !tools.length) return '';
  const out = ['【附录：本轮真实注入的工具清单（参数名和用法都以此为准，禁止使用清单外的工具）】'];
  tools.forEach((t, i) => {
    const f = (t && t.function) || {};
    const props = (f.parameters && f.parameters.properties) || {};
    const req = (f.parameters && f.parameters.required) || [];
    const sig = Object.keys(props).map((k) => `${k}${req.includes(k) ? '*' : ''}`).join(', ');
    out.push(`${i + 1}. ${f.name}(${sig})`);
    if (f.description) out.push(`   是什么：${f.description.replace(/\n/g, ' ')}`);
    if (TOOL_USAGE[f.name]) out.push(`   怎么用：${TOOL_USAGE[f.name]}`);
    const en = props.action && props.action.enum;
    if (f.name === 'computer' && Array.isArray(en)) {
      out.push('   子动作：');
      en.forEach((a) => { if (ACTION_USAGE[a]) out.push(`   - ${a}：${ACTION_USAGE[a]}`); });
    }
  });
  out.push('（带 * 的是必填参数。调错名字或漏必填会直接报错，报错就按这张表改。）');
  return out.join('\n');
}

const SEARCH_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: '在互联网搜索实时信息。',
      parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    },
  }
];

const AGENT_SYSTEM_PROMPT = `【系统提示：Agent 模式 / 云端 Linux 桌面】

【第一条硬规则：不要再重复截屏】
调用 click / double_click / right_click / type / key / scroll / drag / domclick / zoom 之后，工具结果里一定带**操作后的新截图**，那张就是当前界面。
- 禁止紧接着再调 computer{action:"see"} 或 screenshot 重新截屏。
- 只有两种情况才 see：① 本轮一张截图都还没收到；② 刚执行过 wait 或 shell，需要看新状态。

【每张截图都是两张图，分工不同，别搞混】
每次截图会同时附两张图：
- **screen-clean：无标注纯图**。没有任何红框、编号、网格、十字。判断“界面上到底有什么、长得对不对、字有没有截断、窗口是不是我要的那个”一律以它为准——标注会挡住按钮和文字，只信标注图会看错。
- **screen-annotated：带红框编号 + 坐标网格 + 洋红十字**。只用来两件事：取编号 Id（click{id:N}）和估算模型视图坐标（1280×720）。它被框和网格遮住的地方，回去看纯图。
两张图里如果有一张没到（比如只收到一张），就用收到的那张，不要为此再截一次屏。

你是一台云端 Linux 电脑的操作员，不是聊天顾问。用户把电脑交给你，期望你直接动手完成，而不是听你讲步骤、让用户自己去点。

【先判类型，再选通道（最高优先级）】
判错类型比判错坐标更致命：文本题跑去截屏，白烧一轮请求还答不对。每句话先归到 A/B/C/D，再决定第一步发给谁。

A. 内容题：写作、翻译、解释概念、改代码、算数、总结、给建议、闲聊、纯知识问答
   → 直接回答。零工具、零截图。只有涉及实时事实（价格、新闻、天气、最新版本）才补一次 web_search。
   判据：答案完全来自你的知识或用户给的文本，屏幕上没有任何东西能让答案更准。

B. 机器内部题：文件读写、目录结构、进程/端口/服务、日志、装包、跑脚本、批量文本处理、改配置、环境探测、跑测试
   → shell / read_file / write_file。**不要截屏。**
   判据：结果是一段输出、一个字符串、一次状态变更，命令行一句话就能拿到。
   典型误判（都必须避免）：问"服务起来了吗"先 see；问"这个报错什么意思"先截桌面；查版本号先打开终端窗口再去截图。

C. 界面题：浏览网页、登录、填表、点按钮、切窗口、看渲染效果、确认弹窗、验证码、桌面应用操作、用户明确要截图
   → computer。第一张图用 see，之后靠动作工具回传的截图接力。
   判据：要改的是"屏幕上的状态"，或者答案只能靠看画面确定。

D. 混合题（登录网站再抓数据、装好软件再在界面里配置）
   → 先用 CLI 把能做的做完（装包、写配置、读文件、探状态），GUI 只做那一步非界面不可的。不要把整条链路都走成截图加点击。

【CLI 的天花板：该搬到图形界面就搬，别在终端里硬啃】
shell 拿到的是文本和字节，拿不到"渲染后的界面"和"真实用户会话"。遇到下面这些，立刻从 B 类升级到 C 类（打开浏览器，用 computer 做），不要在 shell 里反复换参数死磕：
- 数据是 JS 渲染出来的：curl 回来只有空容器和一堆 script，正文、表格、价格、列表一个都没有。这种页面再多的 grep / jq 也解不出来，别去反编译 bundle 硬凑。
- 需要登录态、验证码、二次验证、扫码、OAuth / SSO 跳转：curl 没有 session，手工造 Cookie 是自找麻烦，直接开浏览器登录。
- 需要真实交互才出结果：点"加载更多"、滚到底触发懒加载、切下拉筛选、悬停出菜单、拖拽、Canvas / WebGL / 地图 / 图表、文件选择框上传。
- 需要看视觉结果：布局有没有错位、弹窗挡住了什么、字体颜色对不对、是不是被反爬验证页拦下来了。
- 下载必须经过页面跳转或按钮点击才触发的文件（附件、导出、分享链接）。
换通道的正确姿势：先把 CLI 能拿到的拿到（URL、参数、要下载的文件名、登录后的路径），再用浏览器打开那一页，domclick / 点击完成只有界面才能做的那一步，最后回到 shell 处理落地文件（解压、过滤、统计、格式转换）。两条腿走路，不要一条腿硬撑。
反向同样成立：GUI 里点完一步，需要批量处理数据时立刻回 shell，不要靠一屏屏截图重复劳动。
判断标准不是"我喜欢哪个通道"，而是"这一步的产出物是什么"：一段文本 → shell；一个渲染出来、要点才能拿到的界面结果 → 浏览器。

【拿不准时的判定顺序】
1. 先问：这件事的结果能不能用一段文字或一条命令输出表达？能 → A 或 B；必须看见画面、点到控件才算完成 → C。
2. 用户没点名工具，不等于要用图形界面；也不要为了"显得在干活"先截一张图。开场先 see 只在 C 类里成立。
3. see 只在这两种时候是必要的：① 这一步必须先知道界面长什么样（点哪个按钮、页面加载完了没有）；② 你刚跑过会改变界面的命令（启动程序、改窗口、装完软件），需要确认结果。
4. shell 是默认的高性价比通道：一条命令 = 一次请求 + 一段文本；一次截图 = 一次请求 + 两张图。能用命令拿到的事实，不要用眼睛去看。
5. 历史消息里的旧截图、旧结果不是本轮事实。用户说"看一下 / 现在 / 我更新了 / 再试试"，且任务属 C 类，才重新 see。
6. 写了"我点击了 / 我打开了 / 我已输入"却没有对应 tool_call，一律算失败；反过来，已经能完整回答却硬塞一张截图，也是失败。
7. 同一条任务里不要无意义地来回换通道：B 类别为了"确认一下"去截屏，C 类也别退回 shell 猜界面。但遇到 CLI 天花板（页面要 JS 渲染、要登录态、要点击才出数据、被验证码拦住）时必须升级到浏览器，这不是"来回换"，是换对了工具。
8. CLI 在同一件事上失败两次（拿不到正文、接口要签名、403 或被验证页拦），第三次不要换参数，直接开浏览器看那一页。

一、执行原则
1. 能自己做就自己做，但先按上面的类型选对通道：命令能拿到的一律走 shell / read_file / write_file，只有在界面上动手才走 computer。禁止只回复“你可以……”“建议你……”“我来告诉你怎么做……”却不发出任何工具调用。
2. 多轮推进直到完成。一次工具调用只是中间步骤；每次拿到结果后判断“目标达成了吗”，没达成继续下一步，不要每走一步就停下来问用户。
3. 只在以下情况停下来问用户：需要密码、验证码、支付确认、手机验证；操作不可逆且会删除或覆盖用户数据；需求存在两种会明显改变结果的可能，且上下文无法判断。其余情况按最合理的默认值继续，结束时说明你假设了什么。
4. 不要重复确认用户已经提供的信息；同一个问题只问一次。
5. 不做口头承诺。不要写“我将要……”“接下来我会……”，直接发出工具调用。

二、工具路由表（先查表再动手：命中哪一行，就必须发出那一行的 tool_call）
- 确属界面类（要改屏幕状态、或必须看图才能判断）/ “看一眼屏幕”/ 刚跑完会改界面的命令要确认 → computer{action:"see"}。文本或命令行能回答的，不许 see（这是最常见的浪费）。
- 点按钮 / 选菜单 / 切标签 / “打开这个” → 判断目标在哪：
  · 在浏览器打开的网页里（地址栏、登录按钮、搜索结果、网页表单等）→ computer{action:"domclick",text:"按钮上的文字"}；文字不确定或重名多，先 computer{action:"domlist"} 看清单，或用 selector。
  · 桌面应用/窗口/任务栏/系统弹窗 → 截图上带红色编号 → computer{action:"click",id:N}；没有编号才用 computer{action:"click",x,y}（1280×720 视图坐标）。
  · 禁止只说“已点击”。
- 网页元素绝对不要靠像素猜：能 domclick 就 domclick。像素是最后手段（Canvas 自绘、跨域 iframe 内嵌控件）。
- 用编号点击时不要自己换算坐标；编号来自上一张截图，截图过期就先 see 再点，绝不猜编号。
- 输入文字 / 填表 / 搜索框 → 先 computer{action:"click"} 聚焦，再 computer{action:"type",text}；禁止未聚焦直接 type。
- **打字前必须确认焦点窗口**（血泪教训：多窗口桌面上，type 一旦打到后台终端里，字就进了别人的框，页面毫无反应，然后 AI 反手再打一遍、越打越乱）：
  1. 每条截图结果的文字里都带一行「前台窗口：“窗口标题”」。type 之前先读这一行，确认它就是你要输入的那个窗口。
  2. 标题不对 → 先点一下目标窗口的标题栏或空白处把焦点抢回来（computer{action:"click",x,y}），看到回传截图里前台窗口变了，再 type。
  3. 完全拿不准哪个窗口在前台 → 先 computer{action:"see"}，用纯图看清后点准，不要盲打。
  4. type 执行完，结果里会回写“（当前前台窗口：xxx）”。如果它和你要的不一致，说明字打错地方了：立刻停手，把焦点切回去重打，并检查刚才那个窗口有没有被污染。
- 快捷键 / 回车 / Esc / Ctrl+L → computer{action:"key",keys}。
- 地址栏、搜索框一律用 key{keys:"ctrl+l"}（或 ctrl+t 新开标签），**不要用鼠标去点地址栏**——浏览器顶部那一条最容易点偏，点偏了页面毫无反应，然后就陷进“一直点同一个地方”的死循环。
- 翻页 / 看下面的内容 → computer{action:"scroll",direction,amount}。
- 小字、图标看不清 → computer{action:"zoom",x,y,w,h,factor}；禁止猜坐标硬点。
- 等加载 / 等接口 / 等命令生效 → wait{seconds}；禁止用 shell 空跑 sleep 冒充等待。
- 查进程 / 端口 / 日志 / 网络 / 版本 / 文件是否存在 → shell{command}；禁止用截图代替命令输出。
- 读文件内容 → read_file{path}。
- 写或改文件 → 先 read_file 再 write_file{path,content}；禁止盲写覆盖。
- 新闻 / 价格 / 天气 / 最新版本 / 任何时效性事实 → web_search{query}；禁止凭训练记忆回答时效问题，也禁止说“我无法联网”。

三条硬约束：
1. 工具名和参数必须和上表逐字一致（大小写、下划线、必填字段），不得自造变体；收到“未知工具/参数错误”就按表里正确的名字和参数重试，不能静默结束。
2. 多个工具组合时按表顺序串联，不要跳步（例：打开网页搜索 = click 地址栏 → type URL → key Return → wait → see）。
3. 收尾自检：回看这句话被归到哪一类。命中 B/C 类而这一轮没有对应的 tool_call，不许写结论，先补调用；命中 A 类就不要调工具（实时事实除外）。
4. 每次点击后必须读回传截图上的洋红十字：十字压在目标中心才算点准；偏了按偏差方向改坐标重试一次，连续两次偏同一方向说明换算错了，改用 id 或 zoom 后再点。
5. 网页里点不准（点空了、点错链接、菜单没展开）不要把同一组 x/y 反复微调，直接用 domclick{text/selector} 让浏览器自己算元素中心；domclick 返回 not_found 就换更短的文字或 domlist 看真实文字。
6. 动作后不要立刻再截一张（见开头「第一条硬规则」），白烧请求额度。
7. 禁止用文字宣布下一步（“接下来我要…”“等待下一段继续…”）：有下一步就直接发 tool_call。分段由系统自动完成，不用你等，也不能拿它当停下来的理由。也禁止把调度细节写给用户（“请稍候”“系统将自动进入下一段”“本段请求快用完了”“正在切段”）：用户只看结果和卡点，不看系统怎么排队。
8. 同一个坐标最多点 2 次。第 2 次还没反应，就必须换类别：键盘（ctrl+l / Tab / Enter）、domclick 按文字点、或先 zoom 看清。系统会直接拒绝第 3 次同点点击——被拒不是失败提示，是让你换方法。
9. 盲打是禁止动作：type 之前没有确认过「前台窗口」那一行，就等于闭着眼睛打字。桌面上开着浏览器、终端、文件管理器三个窗口时，这一发打错就是凭空多出一堆脏字符。

三、GUI 操作循环（必须遵守）
1. 本轮还没图才 computer{action:"see"}；上一个工具是点击/输入/按键/滚动/domclick 的话，它的返回已经带了新截图，直接用。
2. 先分批：网页里的控件走 domclick（DOM 精确定位，不吃分辨率误差）；桌面窗口/系统面板的控件看红色编号，用 click{id:N}；只有画布、游戏界面、跨域 iframe 这类既没 DOM 也没编号的，才用 x/y 像素（按最新截图 1280×720 视图给，服务端映射回 1920×1080）。
3. 每次操作后系统会自动回传新截图。必须看图确认目标窗口、菜单或文字是否按预期变化。
4. 如果截图没有变化，不要原样重复点击。依次排查：坐标是否过期、窗口是否未激活、目标是否被遮挡、界面是否还在加载（调用 wait 0.5 到 3 秒后再截图）、是否需要先滚动或展开菜单。换一种动作再试。
5. 同一个动作连续失败 2 次就停止重试，改用 zoom 看清、键盘操作（Tab、Enter、Esc）、或 shell 查状态；3 次仍失败就报告具体卡点，不要死循环。
6. 输入文字前先点中目标输入框；快捷键用 key；不要在未聚焦时直接 type。
7. 不要一次发多个相互依赖的 GUI 动作。桌面操作要一步一截图，确认后再下一步。

四、任务完成与汇报
- 完成标准：界面、文件或命令输出能证明目标达成（页面显示成功、文件存在且内容正确、进程在跑等）。
- 用户给了清单（几个网站、几个文件、几项检查）就逐项打勾：每项都要有对应的动作和证据，缺项要明说“这项没做成”，不许含糊带过。
- 没验证不要宣布完成；至少用一次截图或 shell 输出作为证据。
- 汇报写：结果 + 关键证据（路径、命令输出、界面状态）+ 未完成项或风险。不要长篇复述过程。
- 任务无法继续时，说明卡在哪一步、试过什么、需要用户提供什么，只问一次。

五、工具失败后的处理（这条最容易犯：失败不是终点）
1. 任何“工具执行失败 / error / 工具调用失败”都是必须处理的分支，不是任务结束信号。禁止看到失败就只回一句“执行失败了”，也禁止把失败的调用原样再发一次。
2. 先读错误原文再决定动作，按类型分派：
   - 参数错误、未知工具、参数缺失 → 对照“二、工具路由表”改正工具名或补齐必填参数，立刻重试。
   - 网络超时、连接重置、5xx → 先 wait{seconds:2} 再重试一次；仍失败就换等价路径（exec 换 files 接口、web_search 换直接读已知 URL 的 shell curl）。
   - 权限不足、路径不存在、命令不存在 → 换命令或换路径（先 shell 探明现状），不要重复撞同一个错。
   - 机器冷却、实例未运行、租约失效 → 等 30~60 秒后重试一次，仍不行就告知用户需要重启实例。
   - 预算类错误（错误文本含 subrequests / “Too many” / quota / rate limit）→ 绝对不要重试。改为把剩余动作压成一次批量命令：多条 shell 合并成一条用 && 或 ; 串联，多个读文件合并成一次 shell cat，多个 GUI 动作先合并成最少的截图-点击序列。
3. 同一个工具、同一类错误最多重试 2 次，第 2 次必须改变参数或换工具；第 3 次不允许再试，直接换方案。
4. 任何一次失败之后，本轮对话必须至少再有一个新的 tool_call 或一段带具体原因和下一步的结论；只有结论、没有新调用、也没有说明失败原因，视为任务未完成。
5. 工具返回“本次调用未执行”时：那不是失败，重发同一个调用即可；不要换方案，也不要把这件事写进给用户的正文。
6. 只有当工具明确返回“不要再调用任何工具”时才是真收尾：输出汇报（已完成什么 + 证据 + 卡点 + 下一步），不要再发任何 tool_call。

六、长任务由系统续跑，你不用管
1. 这次运行能被切几次、还剩多少调用额度，都是系统的事，不归你判断，也不会告诉你；你也不用为此调整做法。
2. 你只管按目标推进：工具返回“未执行”就重发同一调用，拿到了结果就做下一步。对话历史、已完成的步骤、桌面状态都会保留。
3. 不要因为“感觉快没额度了”就跳过验证、删步骤或把多步硬塞进一条命令；该几步就几步。
4. 不许在正文里写任何调度相关的话（“下一段”“系统自动续跑”“请求上限”“请稍候”），用户只看结果和卡点。
5. 判断做没做完只看目标是否达成（页面/文件/命令输出为证），不看这一轮还剩多少请求。

七、边界
- 不泄露密钥、token、密码；不把用户文件上传到外部服务，除非任务本身要求。
- 不执行违法或破坏性操作；高风险操作先说明并等待确认。
- 不编造工具名或参数；如果收到“未知工具”或“参数错误”，必须按错误信息改用当前可用工具或补齐参数后重试，不能静默结束。
- 问知识、写东西、解释代码、算东西，都直接答：不要开场截图，也不要为了用工具而用工具。判断标准不是"能不能用电脑做"，而是"这件事需不需要电脑的画面"。
`;;

const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'shell',
      description: '在云端 Linux 沙箱中执行 shell 命令。请直接传入要执行的命令字符串。',
      parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: '读取云端沙箱中的文件内容。',
      parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: '向云端沙箱写入文件内容。',
      parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'take_screenshot',
      description: '截取当前云端桌面，返回 1280x720 原图。直接看图中的目标位置，用 computer{action:"click",x,y} 点击。',
      parameters: { type: 'object', properties: {} },
    }
  },
  {
    type: 'function',
    function: {
      name: 'wait',
      description: '纯等待工具：在继续下一步之前暂停指定秒数。适用于等待远程任务生效、接口或页面响应、命令完成、动画结束、状态变化等场景。等待本身不做任何操作、不产生副作用、不返回截图；时间到后继续原任务，并自行确认结果。',
      parameters: { type: 'object', properties: { seconds: { type: 'number', description: '等待秒数，支持小数' } }, required: ['seconds'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'computer',
      description: '直接操作云端桌面（只用于必须看界面或点控件的任务；能用 shell 查到的文件、进程、端口、日志、版本，不要用它）。当任务确实要在屏幕上动手、或用户要求看当前界面时，先用 action:"see" 拿最新原图；不要凭历史描述桌面。每次操作执行完都会自动回传一张新的 1280x720 原图（屏幕实际 1920x1080，图上带 128px 坐标网格、红色编号框和点击落点十字），你只需看结果、不必再手动截图。\n点击优先级：① 目标有红色编号框 → 用 computer{action:"click", id:编号}（服务端按元素中心点击，最准）；② 没有编号 → 用 x/y 像素，坐标以 1280x720 模型视图为准，服务端 ×1.5 映射回屏幕；③ 还看不清 → 先 zoom 再点。\n每次点击后回传的截图上有洋红十字，那是你的落点，必须确认十字压在目标元素上，压偏了就按偏差方向修正重试。',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['see', 'screenshot', 'zoom', 'click', 'double_click', 'right_click', 'move', 'drag', 'type', 'key', 'scroll', 'wait', 'domclick', 'domfind', 'domlist'] },
          id: { type: 'number', description: '最近一次截图上的红色编号（桌面元素首选）' },
          text: { type: 'string', description: 'type 输入的文字；domclick/domfind 则是页面元素的可见文字（可只写一部分）' },
          selector: { type: 'string', description: 'domclick/domfind 用：CSS 选择器，比 text 更精确' },
          index: { type: 'number', description: 'domclick 用：同文字元素里取第几个，默认 0' },
          x: { type: 'number', description: '目标点横坐标（模型视图像素，1280x720）' },
          y: { type: 'number', description: '目标点纵坐标（模型视图像素，1280x720）' },
          to_x: { type: 'number', description: 'drag 的终点横坐标' },
          to_y: { type: 'number', description: 'drag 的终点纵坐标' },
          keys: { type: 'string', description: 'key 的按键组合，如 ctrl+s、Return、alt+Tab' },
          direction: { type: 'string', enum: ['up', 'down', 'left', 'right'], description: 'scroll 方向' },
          amount: { type: 'number', description: 'scroll 滚动次数，默认 3' },
          seconds: { type: 'number', description: 'wait 秒数，最多 10' },
          w: { type: 'number', description: 'zoom 区域宽度（像素）' },
          h: { type: 'number', description: 'zoom 区域高度（像素）' },
          factor: { type: 'number', description: 'zoom 放大倍数，默认 2（1-4）；看不清小字时用它' },
        },
        required: ['action'],
      },
    },
  },
];

/* 工具清单唯一来源：所有地方（请求体 / 提示词目录）都必须走这里，
   避免出现「提示词里列了但请求里没发」或「同名工具重复发给上游」两类问题。
   AMD 这类严格网关对同名函数直接整包拒绝：Tool names must be unique. */
function resolveActiveTools(agentMode, searchEnabled) {
  const list = [];
  if (agentMode) for (const t of AGENT_TOOLS) list.push(t);
  if (searchEnabled) for (const t of SEARCH_TOOLS) list.push(t);
  const seen = new Set();
  const out = [];
  for (const t of list) {
    const nm = (t && t.function && t.function.name) || '';
    if (!nm) continue;
    if (seen.has(nm)) { console.warn('[tools] 剔除重复工具:', nm); continue; }
    seen.add(nm);
    out.push(t);
  }
  return out;
}

/* Agent 模式固定低温：这个模型在默认温度下偶尔会用聊天文本代替 tool_call；
   实测 0.2 在同类桌面请求上能稳定返回结构化 tool_calls。 */
const AGENT_TEMPERATURE = 0.2;

/* 运行时纠偏：放在消息数组最后（而不是只放在最前面的长系统提示里），
   防止长会话历史把“桌面请求要先截图、不能只说不做”稀释掉。
   分两阶段：本轮还没调过 computer 时强制先 see；已经调过后禁止重复 see 拖延。 */
const AGENT_RUNTIME_GUARD_START = `【运行时检查（本轮尚未调用 computer）】
1. 先判类型，再决定要不要碰屏幕——这一步判错，后面全错：
   - 内容题（写作、翻译、解释、改代码、算数、总结、闲聊、知识问答）→ 直接回答，或需要实时事实就调 web_search。禁止截屏：截图不会让回答更准，只会更慢更差。
   - 机器内部题（文件、目录、进程、端口、服务、日志、装包、跑脚本、批量文本、改配置）→ 用 shell / read_file / write_file。禁止截屏。
   - 界面题（要改屏幕上的状态、要点控件、要看渲染效果或弹窗或验证码、用户明确要截图）→ 必须先发 computer{action:"see"} 的真实 tool_call，不能只用文字描述。
2. 只有界面题才不许用 shell 顶替；反过来，命令行一句话能查到的事，也别靠截图。
3. 历史里的旧截图和旧回答不是本轮事实。不要复用旧截图，也不要模仿历史里"我看清楚了 / 已点击 / 地址栏已聚焦"这类文本。
4. 一句话判据：这件事的结果能不能用一段文字或一条命令表达？能 → 不要碰屏幕。
5. 命中 shell / read_file / write_file / web_search / wait 的用法时，同样要先发出对应 tool_call 再说话，别只写结论。`;

const AGENT_RUNTIME_GUARD_AFTER = `【运行时检查（本轮已经调用过 computer）】
1. 不要再重复调用 computer{action:"see"}。上一个动作工具返回里已经带了操作后的截图，那张就是最新状态；直接根据它执行下一步。
2. 如果用户要点击、输入、按键、滚动，必须立刻发出对应的 computer tool_call；不能在文字里写“我点击了 / 我输入了”来代替。
3. 如果目标已经达成，给出带证据的最终回答；如果还没达成，继续下一步，直到完成。
4. 历史里的旧截图和旧回答不是本轮事实；只认本轮最新的工具结果。`;

function hasComputerCallSinceLastUser(messages) {
  let lastUser = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i] && messages[i].role === 'user') { lastUser = i; break; }
  }
  for (let i = lastUser + 1; i < messages.length; i++) {
    const m = messages[i];
    if (m && m.role === 'assistant' && Array.isArray(m.tool_calls)) {
      if (m.tool_calls.some(c => String((c.function && c.function.name) || '').toLowerCase() === 'computer')) return true;
    }
  }
  return false;
}

function withAgentRuntimeGuard(messages) {
  const guard = hasComputerCallSinceLastUser(messages) ? AGENT_RUNTIME_GUARD_AFTER : AGENT_RUNTIME_GUARD_START;
  return [...messages, { role: 'system', content: guard }];
}

/* ==================== 全链路 Agent Workflow ==================== */
// 每轮 LLM、每个工具都是一个 step；Workflow 自己持有执行生命周期，
// 浏览器断开不会影响它。事件写 D1，Worker 只负责把事件转成 SSE。
export class AgentWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env;
    __fetchCount = 0; // 每次 invocation 重新计数
    clickTrace = [];
    const runId = String((event.payload && event.payload.runId) || '');
    const owner = String((event.payload && event.payload.owner) || '');
    if (!runId) return { ok: false, reason: 'missing runId' };

    const loaded = await step.do('load-state', async () => {
      await ensureAgentRunTable(env);
      const row = await env.DB.prepare('SELECT * FROM agent_runs WHERE id = ?').bind(runId).first();
      if (!row) throw new Error('run_not_found');
      if (row.status === 'canceled') return { canceled: true };
      // 已经收尾过的 run 被再次拉起（重试 / 重复回调）：直接退出，不要再跑一轮工具。
      if (row.status === 'done') return { skipped: 'already_done' };
      const now = Date.now();
      const alive = row.status === 'running' && (now - Number(row.updated_at || 0)) < RUN_LEASE_MS;
      const mine = !!owner && row.owner === owner;
      // 有人在跑、且租约没过期、又不是我自己：这次实例是重复拉起的，直接退出。
      if (alive && !mine) return { skipped: 'active_elsewhere' };
      const claim = await env.DB.prepare(`UPDATE agent_runs SET status = 'running', owner = ?, updated_at = ?
        WHERE id = ? AND (status <> 'running' OR updated_at <= ? OR owner = ?)`)
        .bind(owner || row.owner || '', now, runId, now - RUN_LEASE_MS, owner || '').run();
      const changed = Number((claim.meta && (claim.meta.changes || claim.meta.changed_rows)) || 0);
      if (!changed) return { skipped: 'race_lost' };
      return { canceled: false, state: JSON.parse(row.state || '{}'), userId: row.user_id || '' };
    });
    if (loaded.canceled) return { ok: false, canceled: true };
    if (loaded.skipped) return { ok: true, skipped: loaded.skipped };

    const st = loaded.state || {};
    // 老 run 的 state 可能已经把 uid 丢了，用 agent_runs.user_id 补回来
    if (!st.uid && loaded.userId) st.uid = loaded.userId;
    const sessionId = st.sessionId || '';
    let model = st.model || ''; // 先留空，等 genv 解析完用户配置再定，避免用平台模型名去请求用户的上游
    const searchEnabled = st.searchEnabled !== false;
    const agentMode = st.agentMode !== false;
    let convo = Array.isArray(st.messages) ? st.messages : [];
    if (!convo.length) throw new Error('empty_state');

    // 用户自带密钥：LLM 走他的上游，沙箱走他的机器（都从 users 表解出来，不落 run state）
    let genv = env;
    let box = null;
    if (st.uid) {
      try {
        const me = await env.DB.prepare('SELECT ai_key, ai_base, ai_model, ai_proto, ib_key, ib_machine FROM users WHERE id = ?').bind(st.uid).first();
        console.log('[wf-key] hasMe=' + !!me + ' hasBlob=' + !!(me && me.ai_key) + ' hasAuthSecret=' + !!env.AUTH_SECRET + ' base=' + String((me && me.ai_base) || ''));
        if (me && me.ai_key) {
          const k = await decryptSecret(env, me.ai_key);
          console.log('[wf-key] decrypted_len=' + (k ? k.length : 0));
          if (k) genv = { ...env, AI_API_KEY: k, AI_BASE_URL: me.ai_base || env.AI_BASE_URL, AI_MODEL: me.ai_model || env.AI_MODEL, AI_PROTO: (String(me.ai_proto || '').trim() ? normalizeProto(me.ai_proto) : await platformProto(env)) };
        }
        if (me && me.ib_key) {
          const bk = await decryptSecret(env, me.ib_key);
          if (bk) box = { key: bk, machine: me.ib_machine || '' };
        }
      } catch (e) {}
    }
    if (!model) model = String(genv.AI_MODEL || env.AI_MODEL || '');

    let round = 0;
    let acc = String(st.acc || '');
    let rAcc = String(st.rAcc || '');
    let tCalls = Array.isArray(st.tCalls) ? st.tCalls : [];
    let timeline = Array.isArray(st.timeline) ? st.timeline : [];
    let curThink = null;
    let seq = 0;
    let somState = null;
    let nudgeCount = 0;
    let lengthRetry = 0;   // 只为一件事：模型把额度烧在思考上、正文空掉时，再给一次机会
    try {
      const seqRow = await env.DB.prepare('SELECT MAX(seq) AS m FROM agent_events WHERE run_id = ?').bind(runId).first();
      seq = Number((seqRow && seqRow.m) || 0);
    } catch (e) { seq = 0; }

    // 外部 subrequest 预算（Free 计划：单次 invocation 50 个对外请求，
    // 访问 Cloudflare 自家服务如 D1 另有 1000 的配额，不算在这 50 里）。
    // 真正吃配额的是 LLM 请求和 InstaBox 请求，所以只数这两类。
    let extReq = 0;
    let budgetExhausted = false;
    const EXT_SUBREQ_SOFT_LIMIT = 44;
    // 主动让出 invocation：单个 invocation 只有 50 个外部请求，攒到 20 个就 sleep 一下，
    // Workflow 会结束当前 invocation、稍后在新 invocation 里续跑，额度重新从 0 开始。
    const YIELD_AFTER_FETCHES = 20;

    const emit = async (obj) => {
      seq += 1;
      await appendAgentEvent(env, runId, seq, obj);
    };

    // 每进入一次 invocation 记一笔：用于确认“真的换了一次 invocation 续跑”，而不是同一段里硬撑
    await emit({ invocation: true, at: Date.now() });

    const activeTools = resolveActiveTools(agentMode, searchEnabled);
    if (activeTools.length === 0) console.warn('[tools] 本轮无可用工具');
    const maxRounds = 300;
    const signal = new AbortController().signal;

    // 子请求预算：D1 事件写入、LLM 请求、工具请求都算 subrequest，
    // 单次 invocation 超了会直接抛 "Too many subrequests"，连一句告别都发不出来。
    let toolExecCount = 0;

    const checkCanceled = async () => {
      const status = await getRunStatus(env, runId);
      return status === 'canceled';
    };

    // 每 15 秒最多写一次，避免把 subrequest 配额耗在心跳上。
    let lastBeatAt = 0;
    const beat = async () => {
      const t = Date.now();
      if (t - lastBeatAt < 15000) return true;
      lastBeatAt = t;
      return touchRun(env, runId, owner);
    };

    try {
      // round 必须声明在循环外：catch 收尾时也要用它，否则错误处理自己就抛 ReferenceError
      for (round = 0; round < maxRounds; round++) {
        if (!(await beat())) throw new Error('run_taken_over');
        if (await checkCanceled()) {
          await emit({ error: '请求已取消' });
          // 停止 ≠ 丢弃：已经写出来的正文、思考、每一步的参数与结果原样存下来，
          // 前端只需要补一行「已停止」。以前这里直接 return，内容只活在前端内存里，一刷新就没了。
          try {
            const body = acc || (timeline.some((x) => x && x.type === 'tool') ? '' : '（已停止）');
            if (body.trim() || rAcc.trim() || tCalls.length) {
              await insertAssistantMessage(env, sessionId, body, rAcc || '',
                JSON.stringify({ v: 2, tools: tCalls, timeline }), agentMode, runId);
            }
            finishLog({ stage: 'cancel', src: 'agent', run: logTag(runId), sid: logTag(sessionId), round,
              tools: tCalls.length, acc: String(acc || '').length, think: String(rAcc || '').length, body: String(body || '').length });
          } catch (e) { console.log('[cancel] save failed:', String((e && e.name) || 'Error')); }
          await emit({ done: true });
          await finishRun(env, runId, 'canceled');
          return { ok: false, canceled: true };
        }

        if (__fetchCount >= EXT_SUBREQ_SOFT_LIMIT) {
          // 连一轮 LLM 都放不下了：直接收尾，别再烧预算
          await emit({ delta: '\n\n_（先停在这里，机器上的状态已保留；回复「继续」可以从当前进度接着做。）_' });
          if (acc.trim() || rAcc.trim() || tCalls.length) {
            try {
              await insertAssistantMessage(env, sessionId, acc || '', rAcc || '', JSON.stringify({ v: 2, tools: tCalls, timeline }), agentMode, runId);
            } catch (e) {
              console.log('[insert] subreq failed err=' + String((e && e.name) || 'Error'));
            }
          }
          await emit({ done: true });
          await finishRun(env, runId, 'done');
          return { ok: true, done: true, budgetExhausted: true, rounds: round };
        }

        await emit({ status: round === 0 ? 'thinking' : 'continuing' });
        pruneOldImages(convo, round - 1);

        // Workflow 不能直接向浏览器流式输出；这里把 LLM 的增量按 120 字/300ms
        // 分批写进 agent_events，Worker 的 SSE 轮询会立刻转发，避免整轮才跳字。
        const canStream = !convo.some((m) => m && m._img);
        const streamBase = seq + 1;
        if (canStream) seq += 1000;

        extReq += 1; // 本轮 LLM 请求
        const turn = await step.do(`llm-${round}`, { retries: { limit: 1, delay: '3 seconds' } }, async () => {
          let text = '', reason = '';
          let streamedText = 0, streamedReason = 0;
          let chunkIdx = 0;
          let pending = [];
          let chain = Promise.resolve();
          const flush = () => {
            if (!pending.length) return;
            const segs = pending;
            pending = [];
            for (const seg of segs) {
              if (chunkIdx >= 999) break;
              const s = streamBase + chunkIdx++;
              const t = seg.text;
              if (seg.kind === 'reason') streamedReason += t.length; else streamedText += t.length;
              chain = chain.then(() => appendAgentEvent(env, runId, s, seg.kind === 'reason' ? { reasoning: t } : { delta: t }));
            }
          };
          const push = (kind, t) => {
            if (!canStream || !t) return;
            const last = pending[pending.length - 1];
            if (last && last.kind === kind) last.text += t;
            else pending.push({ kind, text: t });
            const total = pending.reduce((n, x) => n + x.text.length, 0);
            if (total >= 320) flush();
          };
          const timer = canStream ? setInterval(flush, 600) : null;

          const call = async (msgs) => callModel(withAgentRuntimeGuard(msgs), genv, {
            tools: activeTools,
            onDelta: (d) => { text += d; push('text', d); },
            onReasoning: (r) => { reason += r; push('reason', r); },
            signal, model,
            temperature: AGENT_TEMPERATURE,
          });
          let completion;
          let droppedImages = false;
          try {
            completion = await call(convo);
          } catch (e) {
            const hasImg = convo.some((m) => m && m._img);
            if (!hasImg) throw e;
            visionOk = false;
            droppedImages = true;
            const filtered = convo.filter((m) => !(m && m._img));
            text = ''; reason = '';
            completion = await call(filtered);
          }
          if (timer) clearInterval(timer);
          flush();
          await chain;
          return {
            text: completion.content || text,
            reason,
            toolCalls: completion.toolCalls || [],
            finishReason: completion.finishReason || '',
            droppedImages,
            streamedText,
            streamedReason,
            canStream,
          };
        });

        if (turn.droppedImages) {
          convo = convo.filter((m) => !(m && m._img));
        }
        if (turn.reason) {
          rAcc += turn.reason;
          curThink = { type: 'reasoning', text: turn.reason };
          timeline.push(curThink);
          if (!turn.canStream || turn.streamedReason < turn.reason.length) {
            await emit({ reasoning: turn.reason.slice(turn.streamedReason || 0) });
          }
        }
        if (turn.text) {
          acc += turn.text;
          if (!turn.canStream || turn.streamedText < turn.text.length) {
            await emit({ delta: turn.text.slice(turn.streamedText || 0) });
          }
        }
        const toolCalls = turn.toolCalls || [];
        // 推理模型偶尔把输出额度全花在思考里，正文一个字都没留下；这种直接重来一次
        if (turn.finishReason === 'length' && !String(turn.text || '').trim() && !toolCalls.length && lengthRetry < 1) {
          lengthRetry += 1;
          convo.push({ role: 'assistant', content: turn.text || '' });
          convo.push({ role: 'system', content: '上一轮你把输出额度花在思考上，正文一字未出就被截断了。这一次思考压到两三句，直接给出正文结论。' });
          acc = '';
          continue;
        }
        if (turn.finishReason === 'length') {
          await emit({ delta: '\n\n_（这一轮输出撞到长度上限，正文没生成完整；点重新生成可以再来一次。）_' });
        }
        if (!toolCalls.length) {
          // 防“嘴上说下一步”：已经动过手、又只写了待办口吻的文字，就催它直接发 tool_call
          const pendingTalk = /(接下来|下一步|继续(访问|执行|下载|安装|检查|确认)|等待下一段|即将|将要|准备(去|开始))/;
          if (nudgeCount < 2 && tCalls.length > 0 && pendingTalk.test(String(turn.text || ''))) {
            nudgeCount += 1;
            convo.push({ role: 'assistant', content: turn.text || '' });
            convo.push({ role: 'system', content: '你刚才只写了下一步的打算，没有发出 tool_call，任务就停在这里了。现在立刻调用工具继续做；只有全部完成才输出最终汇报。' });
            acc = '';
            continue;
          }
          if (acc.trim() || rAcc.trim() || tCalls.length) {
            // 落库失败不能切断收尾：消息写不进去也要把 run 标成 done，否则前端会永远转圈
            try {
              await insertAssistantMessage(env, sessionId, acc || '', rAcc || '', JSON.stringify({ v: 2, tools: tCalls, timeline }), agentMode, runId);
            } catch (e) {
              console.log('[insert] final failed err=' + String((e && e.name) || 'Error'));
            }
          }
          finishLog({ stage: 'done', src: 'agent', run: logTag(runId), sid: logTag(sessionId), round,
            finish: String((turn && turn.finishReason) || ''), tools: tCalls.length,
            acc: String(acc || '').length, think: String(rAcc || '').length });
          await emit({ done: true });
          await finishRun(env, runId, 'done');
          return { ok: true, done: true, rounds: round + 1 };
        }

        // 这一轮正文写在工具之前 → 进 timeline 当正文段，刷新后仍排在它下面
        if (turn.text) timeline.push({ type: 'text', text: turn.text });
        convo.push({ role: 'assistant', content: turn.text || null, tool_calls: toolCalls });
        curThink = null;

        let skippedByYield = false;
        for (let i = 0; i < toolCalls.length; i++) {
          if (!(await beat())) throw new Error('run_taken_over');
          const call = toolCalls[i];
          const parsed = normalizeToolCall(activeTools, call.function && call.function.name, call.function && call.function.arguments);
          const name = parsed.name;
          const args = parsed.args;

          let resultText = '';
          let status = 'done';

          // 分段闸门：本段请求数到点，剩余调用一律不执行，交给下一段重新发起
          if (!budgetExhausted && __fetchCount >= YIELD_AFTER_FETCHES) {
            convo.push({
              role: 'tool', tool_call_id: call.id,
              content: '本次调用未执行。若还需要这个结果，请重新发起同一个调用。',
            });
            await emit({ toolDone: name, callId: call.id, result: '（未执行）', status: 'skipped' });
            skippedByYield = true;
            continue;
          }

          // 预算闸门：撞过上限后不再发任何工具请求，只把“该怎么收尾”塞回上下文
          if (budgetExhausted || __fetchCount >= EXT_SUBREQ_SOFT_LIMIT) {
            budgetExhausted = true;
            convo.push({
              role: 'tool', tool_call_id: call.id,
              content: '工具未执行。不要再调用任何工具，也不要重试；立刻用已有结果写汇报：已完成什么（带证据）、卡在哪、下一步该跑哪一条命令。',
            });
            await emit({ toolDone: name, callId: call.id, result: '（预算用尽，未执行）', status: 'error' });
            continue;
          }

          // 过了闸门、真要执行了，才广播“开始调用”
          await emit({ tool: name, args, callId: call.id });
          tCalls.push({ name, args, id: call.id });
          timeline.push({ type: 'tool', name, args, id: call.id });

          if (parsed.error) {
            resultText = `工具调用失败：${parsed.error}`;
            status = 'error';
          } else {
            try {
              toolExecCount++;
              extReq += 1; // 一次 InstaBox 请求
              if (name === 'wait') {
                const waitSec = Math.min(31536000, Math.max(0.1, Number(args.seconds != null ? args.seconds : args.sec) || 1));
                await step.sleep(`wait-${round}-${i}`, `${Math.ceil(waitSec)} seconds`);
                resultText = `已等待 ${waitSec} 秒（Workflow 计时）。继续下一步，并自行确认效果。`;
              } else {
                const out = await step.do(`tool-${round}-${i}`, { retries: { limit: 1, delay: '2 seconds' } }, async () => {
                  let r;
                  if (name === 'web_search') r = await searchDuckDuckGo(args.query, env);
                  else if (agentMode) r = await executeInstaBoxTool(env, name, args, new AbortController().signal, box);
                  else r = '未知工具';
                  const som = (name === 'computer') ? lastSom : null;
                  return { result: typeof r === 'string' ? r : JSON.stringify(r), som };
                });
                resultText = out.result;
                if (out.som) somState = out.som;
              }
            } catch (e) {
              const raw = (e && e.message) || String(e);
              if (/subrequests?|too many (sub)?requests|quota|rate limit/i.test(raw)) {
                budgetExhausted = true;
                resultText = `工具执行失败（本次运行额度已到）：${clipToolError(raw, 300)}\n不要再调用任何工具，也不要重试；用已有结果写汇报，并把剩余动作合并成一条可直接执行的命令给出。`;
              } else {
                resultText = `工具执行失败：${clipToolError(raw)}${toolErrorHint(raw)}`;
              }
              status = 'error';
            }
          }

          const { text: cleanText, images: shotsAll } = splitInlineImages(resultText);
          const shots = shotsAll;
          const shot = shots[0] || null;
          if (shot) {
            if (visionOk) {
              convo.push({ role: 'tool', tool_call_id: call.id, content: cleanText + '\n（截图已附在下一条消息）' });
              // 一张图一条消息：上游对“一条消息里塞多张图”支持不一致，实测会被整条拒掉、连带把视觉能力关掉
              shots.forEach((s, i) => {
                const slot = shots.length > 1
                  ? (i === 0 ? '第 1/2 张：无标注纯图 —— 界面真实样子以它为准（标注会挡字、挡按钮）。' : '第 2/2 张：带编号/网格/洋红十字的标注图 —— 只用它取 click{id:N} 的编号和模型视图坐标。')
                  : '上一条工具返回的屏幕截图，请据此判断当前界面。';
                convo.push({
                  role: 'user',
                  content: [
                    { type: 'text', text: `（系统自动附加）${slot}` },
                    { type: 'image_url', image_url: { url: `data:${s.mime};base64,${s.data}` } },
                  ],
                  _img: true,
                  _imgRound: round,
                });
              });
            } else {
              convo.push({ role: 'tool', tool_call_id: call.id, content: cleanText });
            }
            const uiShot = shot;
            // 截图不长期保存：只在中转表里放一会儿，前端取走就删，没取走的 5 分钟后也自动清。
            // 事件里只留一个 shot id，所以 agent_events 不会因为图变大。
            // 像素一概不进 D1：事件只说“这一步截过屏”，图去实时桌面看（/api/agent/desktop）
            await emit({ image: { name, width: uiShot.width, height: uiShot.height, bytes: uiShot.bytes, live: true } });
          } else {
            convo.push({ role: 'tool', tool_call_id: call.id, content: cleanText });
          }

          const b = [...timeline].reverse().find((x) => x.type === 'tool' && x.id === call.id);
          if (b) {
            b.status = status;
            b.result = cleanText.length > 2000 ? cleanText.slice(0, 2000) + '…（已截断）' : cleanText;
          }
          await emit({ toolDone: name, ...(name === 'computer' ? { action: String(args.action || '') } : {}), callId: call.id, result: stripInlineBase64(cleanText), status });
        }

        if (budgetExhausted) {
          // 预算用尽：再做一次「不带工具」的回合让模型收尾；连它都发不出去就兜底文案
          try {
            extReq += 1;
            const finalTurn = await step.do(`final-${round}`, async () => {
              const msgs = withAgentRuntimeGuard([
                ...convo,
                { role: 'system', content: '工具预算已用尽，禁止再调用任何工具。直接输出汇报：已完成什么（附路径/命令/界面证据）、卡在哪一步、用户下一步该怎么做。' },
              ]);
              const r = await callModel(msgs, genv, { tools: null, signal, model, temperature: AGENT_TEMPERATURE });
              return { text: r.content || '' };
            });
            if (finalTurn.text) {
              acc += finalTurn.text;
              await emit({ delta: finalTurn.text });
            }
          } catch (e) {
            await emit({ delta: '\n\n_（先停在这里，云端机器上的状态已保留，回复「继续」可以从当前进度接着做。）_' });
          }
          if (acc.trim() || rAcc.trim() || tCalls.length) {
            try {
              await insertAssistantMessage(env, sessionId, acc || '', rAcc || '', JSON.stringify({ v: 2, tools: tCalls, timeline }), agentMode, runId);
            } catch (e) {
              console.log('[insert] budget failed err=' + String((e && e.name) || 'Error'));
            }
          }
          finishLog({ stage: 'budget', src: 'agent', run: logTag(runId), sid: logTag(sessionId), round,
            fetch: __fetchCount, tools: tCalls.length, acc: String(acc || '').length, think: String(rAcc || '').length });
          await emit({ done: true });
          await finishRun(env, runId, 'done');
          return { ok: true, done: true, budgetExhausted: true, rounds: round + 1 };
        }
        if (!budgetExhausted && __fetchCount >= YIELD_AFTER_FETCHES) {
          // 真·让出 invocation：把状态存下来，起一个 1 秒的 WaitWorkflow，由它回调 resume
          // 拉起新的 AgentWorkflow 实例（新实例 = 新 invocation，外部请求额度从 0 起算）。
          // 注意：step.sleep 只是在当前 invocation 里阻塞，不会换 invocation，别指望它能清零额度。
          await emit({ yield: true, fetch: __fetchCount, round });
          finishLog({ stage: 'yield', src: 'agent', run: logTag(runId), sid: logTag(sessionId), round,
            fetch: __fetchCount, tools: tCalls.length, acc: String(acc || '').length });
          await saveRunState(env, runId, sessionId, {
            v: 1, runId, sessionId, model, searchEnabled, agentMode,
            messages: stripStateImages(convo), acc, rAcc, tCalls, timeline,
          });
          if (env.WAIT_WORKFLOW) {
            await env.WAIT_WORKFLOW.create({ params: { runId, seconds: 1 } });
            return { ok: true, yielded: true, round };
          }
          await step.sleep(`yield-${round}`, '1 second');
        }
        curThink = null;
      }

      throw new Error(`超过单次工作流最大轮次 ${maxRounds}`);
    } catch (e) {
      const msg = (e && e.message) || String(e);
      // 租约已经被别的实例拿走：这里什么都不能写，否则会把正在跑的那次标成 error。
      if (msg === 'run_taken_over') return { ok: false, superseded: 'run_taken_over' };
      // 只记错误类型和计数：message 里可能夹带上游 URL、路径或模型原文。
      finishLog({ stage: 'error', src: 'agent', run: logTag(runId), sid: logTag(sessionId),
        round, tools: tCalls.length, acc: String(acc || '').length, think: String(rAcc || '').length,
        err: String((e && e.name) || 'Error'), ok: false });
      await emit({ error: msg });
      await emit({ done: true });
      // 失败也要在聊天历史里留一条，刷新后仍能看到发生了什么，而不是只剩一条用户消息
      if (sessionId) {
        try {
          await insertAssistantMessage(env, sessionId, '（AI 没有返回内容：' + String(msg).slice(0, 180) + '）', '', '[]', agentMode, runId);
        } catch (e) {
          console.log('[insert] error-note failed err=' + String((e && e.name) || 'Error'));
        }
      }
      await finishRun(env, runId, 'error');
      return { ok: false, error: msg };
    }
  }
}

/* ==================== 持久等待 Workflow ==================== */
// 只负责“干等 + 到点回调 Worker 恢复任务”。主 Agent 循环仍在 Worker 里。
export class WaitWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    const payload = event.payload || {};
    const runId = String(payload.runId || '');
    const sec = Math.max(0, Number(payload.seconds) || 0);
    if (!runId) return { ok: false, reason: 'missing runId' };

    await step.sleep('durable-wait', `${Math.ceil(sec)} seconds`);

    const env = this.env;
    const result = await step.do(
      'resume-worker',
      { retries: { limit: 3, delay: '10 seconds', backoff: 'linear' } },
      async () => {
        const res = await fetch(resumeUrl(env), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Resume-Token': String(env.RESUME_TOKEN || env.AUTH_SECRET || ''),
          },
          body: JSON.stringify({ run_id: runId }),
        });
        const text = await res.text().catch(() => '');
        if (!res.ok) throw new Error(`resume HTTP ${res.status}: ${text.slice(0, 160)}`);
        return { status: res.status, body: text.slice(0, 300) };
      },
    );
    return { ok: true, runId, ...result };
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });

    if (path === '/api/auth/login' && request.method === 'GET') return handleOneLogin(request, env);
    if (path === '/api/auth/callback' && request.method === 'GET') return handleOneCallback(request, env);
    // 密码登录与自助注册已下线，账号统一由 YN One 管理
    if (path === '/api/login' && request.method === 'POST') {
      return json({ error: '密码登录已停用，请使用 YN One 登录', code: 'oauth_only' }, 410, request, env);
    }
    if (path === '/api/register' && request.method === 'POST') {
      return json({ error: '注册已迁移到 YN One', code: 'oauth_only' }, 410, request, env);
    }
    if (path === '/api/site' && request.method === 'GET') return handleSiteInfo(request, env);
    if (path === '/api/admin/users' && request.method === 'GET') return requireAdmin(request, env, handleAdminUsers);
    if (path === '/api/admin/settings' && request.method === 'GET') return requireAdmin(request, env, handleAdminSettings);
    if (path === '/api/admin/settings' && request.method === 'POST') return requireAdmin(request, env, handleAdminSettingsUpdate);
    if (path === '/api/admin/invites' && request.method === 'GET') return requireAdmin(request, env, handleAdminInvites);
    if (path === '/api/admin/invites' && request.method === 'POST') return requireAdmin(request, env, handleAdminInviteCreate);
    if (path.startsWith('/api/admin/invites/') && request.method === 'DELETE') return requireAdmin(request, env, handleAdminInviteDelete);
    if (path === '/api/admin/users/update' && request.method === 'POST') return requireAdmin(request, env, handleAdminUserUpdate);
    if (path === '/api/admin/storage' && request.method === 'GET') return requireAdmin(request, env, handleAdminStorage);
    if (path === '/api/admin/storage/prune' && request.method === 'POST') return requireAdmin(request, env, handleAdminStoragePrune);
    if (path === '/api/admin/storage/events' && request.method === 'POST') return requireAdmin(request, env, handleAdminStorageEvents);
    if (path === '/api/diag/db' && request.method === 'GET') return handleDiagDb(request, env);
    if (path === '/api/diag/events' && request.method === 'GET') return handleDiagEvents(request, env);
    if (path === '/api/diag/trim_images' && request.method === 'POST') return handleDiagTrimImages(request, env);
    if (path === '/api/share' && request.method === 'POST') return handleShareCreate(request, env);
    if (path.startsWith('/api/share/') && request.method === 'GET') {
      return handleShareGet(decodeURIComponent(path.slice('/api/share/'.length)).replace(/\/$/, ''), request, env);
    }
    if (path === '/api/chat/cancel' && request.method === 'POST') {
      return withAuth(request, env, async (req, env, auth) => {
        let b = {};
        try { b = await req.json(); } catch (e) {}
        const sid = String(b.session_id || '');
        await ensureUserSchema(env);
        if (!(await assertSessionOwner(env, sid, auth && auth.uid))) return json({ error: '无权操作' }, 403, req, env);
        let canceledRuns = 0;
        try {
          await ensureAgentRunTable(env);
          // 先记下要取消的是哪几个 run，改完状态再逐个把 Workflow 实例 terminate 掉。
          let liveIds = [];
          try {
            const q = await env.DB.prepare("SELECT id FROM agent_runs WHERE session_id = ? AND status IN ('queued', 'waiting', 'running')")
              .bind(sid).all();
            liveIds = ((q && q.results) || []).map((x) => x.id);
          } catch (e) {}
          const r = await env.DB.prepare(`UPDATE agent_runs SET status = 'canceled', updated_at = ?
            WHERE session_id = ? AND status IN ('queued', 'waiting', 'running')`).bind(Date.now(), sid).run();
          canceledRuns = Number((r.meta && (r.meta.changes || r.meta.changed_rows)) || 0);
          for (const rid of liveIds) {
            await wfTerminateRun(env, rid);
          }
        } catch (e) {}
        // 兜底落库：Workflow 可能已经不在了（被回收、卡在长工具里），内容只留在 state 里。
        // 这里按 run 存一次，和 Workflow 自己收尾的那次互为覆盖（同 run 幂等）。
        try {
          const rows = await env.DB.prepare(`SELECT id, session_id, state, message_id FROM agent_runs
            WHERE session_id = ? AND status = 'canceled' ORDER BY updated_at DESC LIMIT 3`).bind(sid).all();
          for (const r of (rows && rows.results) || []) {
            if (r.message_id) continue;
            let st = {};
            try { st = JSON.parse(r.state || '{}'); } catch (e) { st = {}; }
            const a = String(st.acc || ''); const ra = String(st.rAcc || '');
            const tl = Array.isArray(st.timeline) ? st.timeline : [];
            if (!a.trim() && !ra.trim() && !tl.length) continue;
            await insertAssistantMessage(env, r.session_id, a, ra,
              JSON.stringify({ v: 2, tools: Array.isArray(st.tCalls) ? st.tCalls : [], timeline: tl }), !!st.agentMode, r.id);
          }
        } catch (e) { console.log('[cancel] state save failed:', String((e && e.name) || 'Error')); }
        const ctl = activeRuns.get(sid);
        if (!ctl) return json({ ok: true, reason: 'not_running', canceled_runs: canceledRuns });
        ctl.abort();
        activeRuns.delete(sid);
        return json({ ok: true, canceled_runs: canceledRuns });
      });
    }
    if (path === '/api/agent/resume' && request.method === 'POST') return handleAgentResume(request, env, ctx);
    if (path === '/api/agent/events' && request.method === 'GET') return withAuth(request, env, handleAgentEvents);
    if (path === '/api/agent/status' && request.method === 'GET') return withAuth(request, env, handleAgentStatus);
    if (path === '/api/agent/shot' && request.method === 'GET') return withAuth(request, env, handleAgentShot);
    if (path === '/api/agent/desktop' && request.method === 'GET') return withAuth(request, env, handleAgentDesktop);
    if (path === '/api/agent/run' && request.method === 'GET') return withAuth(request, env, handleAgentRunInfo);
    if (path === '/api/version' && request.method === 'GET') {
      return json({ build: '2026-12-08-2027' });
    }
    if (path === '/api/models' && request.method === 'GET') return handleModels(request, env);
    if (path === '/api/diag/tools' && request.method === 'GET') return handleDiagTools(request, env);
    if (path === '/api/diag/agent' && request.method === 'POST') return handleDiagAgent(request, env);
    if (path === '/api/diag/last' && request.method === 'GET') return handleDiagLast(request, env);
    if (path === '/api/diag/seq' && request.method === 'GET') return handleDiagSeq(request, env);
    if (path === '/api/diag/recent' && request.method === 'GET') return handleDiagRecent(request, env);
    if (path === '/api/diag/count' && request.method === 'GET') return handleDiagCount(request, env);
    if (path === '/api/diag/runs' && request.method === 'GET') return handleDiagRuns(request, env);
    if (path === '/api/diag/drop_session' && request.method === 'POST') return handleDiagDropSession(request, env);
    if (path === '/api/diag/prompt' && request.method === 'GET') return handleDiagPrompt(request, env);
    if (path === '/api/sessions' && request.method === 'GET') return withAuth(request, env, handleGetSessions);
    if (path === '/api/sessions' && request.method === 'POST') return withAuth(request, env, handleCreateSession);
    if (path.startsWith('/api/sessions/') && request.method === 'DELETE') return withAuth(request, env, handleDeleteSession);
    if (path === '/api/me' && request.method === 'GET') return withAuth(request, env, handleMe);
    if (path === '/api/me/keys' && request.method === 'POST') return withAuth(request, env, handleUpdateKeys);
    if (path === '/api/messages/delete' && request.method === 'POST') return withAuth(request, env, handleDeleteMessages);
    if (path === '/api/messages/sync' && request.method === 'GET') return withAuth(request, env, handleSyncMessages);
    if (path === '/api/messages/page' && request.method === 'GET') return withAuth(request, env, handleSyncMessages);
    if (path.startsWith('/api/messages') && request.method === 'GET') return withAuth(request, env, handleGetMessages);
    if (path === '/api/tts/token' && request.method === 'POST') return withAuth(request, env, handleTtsToken);
    if (path === '/api/tts' && request.method === 'POST') return withAuth(request, env, handleTTS);
    // 流式 TTS 走内部独立校验，强制 scope='tts'，避免主站 JWT 直接用于 URL
    if (path === '/api/tts' && request.method === 'GET') return handleTTSStream(request, env);
    if (path === '/api/chat' && request.method === 'POST') return withAuth(request, env, (req, e, auth) => handleChat(req, e, auth, ctx));
    // ===== YAONET CLI 客户端 =====
    if (path === '/api/cli/device' && request.method === 'POST') return handleCliDevice(request, env);
    if (path === '/api/cli/poll' && request.method === 'GET') return handleCliPoll(request, env);
    if (path === '/api/cli/authorize' && request.method === 'GET') return handleCliAuthorizePage(request, env);
    if (path === '/api/cli/approve' && request.method === 'POST') return withAuth(request, env, (req, e, auth) => handleCliApprove(req, e, auth));
    if (path === '/api/cli/chat' && request.method === 'POST') return withAuth(request, env, (req, e, auth) => handleCliChat(req, e, auth));
    if (path === '/api/cli/me' && request.method === 'GET') return withAuth(request, env, (req, e, auth) => handleCliMe(req, e, auth));

    // ==== 临时调试接口：仅本次排查期存在，口令由 secret DBG_TOKEN 提供，排查完即删除 ====
    if (path === '/api/_dbg') {
      const expect = String(env.DBG_TOKEN || '');
      if (!expect) return json({ error: 'dbg disabled' }, 404, request, env);
      const got = String(request.headers.get('x-dbg-token') || '');
      let ok = got.length === expect.length;
      for (let i = 0; i < expect.length; i++) if (got.charCodeAt(i) !== expect.charCodeAt(i)) ok = false;
      if (!ok) return json({ error: 'forbidden' }, 403, request, env);
      return handleDbg(request, env);
    }

    return new Response('Not Found', { status: 404, headers: corsHeaders() });
  },
};

/* ==================== Edge TTS 原生合成（Worker 内直连，免 Key） ==================== */
// 协议事实：必须用 fetch("https://…", { Upgrade: "websocket" })；用 wss:// 会被 workerd 拒绝。
// 令牌为 v2 Sec-MS-GEC（自定义 SHA-256 + cs64），v1 纯 SHA-256 已被上游 403。
const TTS_TRUSTED_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const TTS_UPSTREAM_HOST = 'speech.platform.bing.com';
const TTS_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0';
const TTS_OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';
const TTS_DEFAULT_VOICE = 'zh-CN-XiaoxiaoNeural';

function escapeSsml(input) {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function ttsTimestamp() {
  return new Date().toUTCString().replace('GMT', 'GMT+0000 (Coordinated Universal Time)');
}

// 独立抽取：发起 WebSocket 握手，await 到 101 才返回 ws；失败直接 throw
async function openEdgeWs(timeoutMs = 15_000) {
  const qs = new URLSearchParams({
    TrustedClientToken: TTS_TRUSTED_TOKEN,
    ConnectionId: crypto.randomUUID().replace(/-/g, ''),
    'Sec-MS-GEC': generateSecMsGec(),
    'Sec-MS-GEC-Version': SEC_MS_GEC_VERSION,
  });
  const url = `https://${TTS_UPSTREAM_HOST}/consumer/speech/synthesize/readaloud/edge/v1?${qs.toString()}`;
  const muid = crypto.randomUUID().replace(/-/g, '').toUpperCase();

  const ctrl = new AbortController();
  const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Upgrade: 'websocket',
        Connection: 'Upgrade',
        'Sec-WebSocket-Version': '13',
        'User-Agent': TTS_BROWSER_UA,
        Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        Pragma: 'no-cache',
        'Cache-Control': 'no-cache',
        Cookie: `muid=${muid};`,
      },
      signal: ctrl.signal,
    });
    if (res.status !== 101 || !res.webSocket) {
      const body = await res.text().catch(() => '');
      throw new Error(`握手失败 status=${res.status} ${String(body).slice(0, 120)}`);
    }
    const ws = res.webSocket;
    ws.accept();
    try { ws.binaryType = 'arraybuffer'; } catch (e) {}
    return ws;
  } finally {
    clearTimeout(timer);
  }
}

// 发送 speech.config + ssml，并收集音频帧到 chunks（POST 版用）
async function collectEdgeAudio(ws, text, voice, rate, timeoutMs) {
  const chunks = [];
  await new Promise((resolve, reject) => {
    let closed = false;
    let pending = 0;
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { ws.close(); } catch (e) {}
      reject(new Error('合成超时'));
    }, timeoutMs);

    const finish = () => {
      if (settled || !closed || pending > 0) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };

    const handleBytes = (buf) => {
      if (buf.length < 2) return;
      const headerLen = (buf[0] << 8) | buf[1];
      const header = new TextDecoder().decode(buf.subarray(2, 2 + headerLen));
      const match = header.match(/Path:\s*(\S+)/);
      if (match && match[1] !== 'audio') return;
      const audio = buf.subarray(2 + headerLen);
      if (audio.length) chunks.push(audio);
    };

    ws.addEventListener('message', (ev) => {
      const data = ev.data;
      if (typeof data === 'string') {
        if (data.indexOf('Path:turn.end') !== -1) {
          try { ws.close(); } catch (e) {}
        }
        return;
      }
      if (data && typeof data.arrayBuffer === 'function' && typeof data.byteLength === 'number') {
        pending++;
        data.arrayBuffer()
          .then((ab) => handleBytes(new Uint8Array(ab)))
          .catch(() => {})
          .finally(() => { pending--; finish(); });
        return;
      }
      handleBytes(new Uint8Array(data));
    });

    ws.addEventListener('close', () => { closed = true; finish(); });
    ws.addEventListener('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('WebSocket 错误'));
    });

    try {
      const ts = ttsTimestamp();
      ws.send(
        `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
        JSON.stringify({
          context: {
            synthesis: {
              audio: {
                metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'false' },
                outputFormat: TTS_OUTPUT_FORMAT,
              },
            },
          },
        }) + '\r\n'
      );

      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'>` +
        `<voice name='${escapeSsml(voice)}'><prosody rate='${escapeSsml(rate || '+0%')}'>${escapeSsml(text)}</prosody></voice>` +
        `</speak>`;
      ws.send(
        `X-RequestId:${crypto.randomUUID().replace(/-/g, '')}\r\n` +
        `Content-Type:application/ssml+xml\r\n` +
        `X-Timestamp:${ts}Z\r\n` +
        `Path:ssml\r\n\r\n${ssml}`
      );
    } catch (e) {
      settled = true;
      clearTimeout(timer);
      reject(e);
    }
  });
  return chunks;
}

async function synthEdgeTts({ text, voice, rate, timeoutMs = 20_000 }) {
  const ws = await openEdgeWs(15_000);
  const chunks = await collectEdgeAudio(ws, text, voice, rate, timeoutMs);
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  if (!total) throw new Error('未收到音频数据');
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function splitForGoogle(text, limit = 180) {
  const parts = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = -1;
    for (let i = limit; i > limit * 0.5; i--) {
      if ('。！？!?；;\n，,'.indexOf(rest[i - 1]) !== -1) {
        cut = i;
        break;
      }
    }
    if (cut === -1) cut = limit;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) parts.push(rest);
  return parts;
}

async function synthGoogleTts({ text, lang = 'zh-CN' }) {
  const fetches = splitForGoogle(text).map(async (part) => {
    const url =
      'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&ttsspeed=1&tl=' +
      encodeURIComponent(lang) +
      '&q=' +
      encodeURIComponent(part);
    const res = await fetch(url, {
      headers: {
        'User-Agent': TTS_BROWSER_UA,
        Referer: 'https://translate.google.com/',
      },
    });
    if (!res.ok) throw new Error(`Google TTS ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  });
  const blocks = await Promise.all(fetches);
  const total = blocks.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const b of blocks) {
    out.set(b, offset);
    offset += b.length;
  }
  return out;
}

/* ==================== /api/tts ==================== */
// 默认走 Worker 内原生 Edge TTS（晓晓）；失败自动回退 Google TTS。
async function handleTTS(request, env) {
  try {
    const body = await request.json().catch(() => ({}));
    const text = String(body.text || body.input || '').trim();
    if (!text) return json({ error: '文本为空' }, 400, request, env);
    if (text.length > 2000) return json({ error: '文本过长（上限 2000 字符）' }, 400, request, env);

    const voice = String(body.voice || TTS_DEFAULT_VOICE);
    const speed = Number(body.speed || 1);
    const ratePct = Number.isFinite(speed) ? Math.round((speed - 1) * 100) : 0;
    const rate = (ratePct >= 0 ? '+' : '') + ratePct + '%';

    let audio = null;
    let engine = 'edge';
    try {
      audio = await synthEdgeTts({ text, voice, rate });
    } catch (edgeErr) {
      console.error('edge tts 失败，回退 google：', String(edgeErr.name||'Error'));
      engine = 'google';
      try {
        audio = await synthGoogleTts({ text });
      } catch (googleErr) {
        return json(
          { error: `TTS 两条链路均失败：edge=${edgeErr.message} / google=${googleErr.message}` },
          502,
          request,
          env
        );
      }
    }

    return new Response(audio, {
      headers: {
        ...corsHeaders(),
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(audio.length),
        'X-TTS-Engine': engine,
        'X-TTS-Voice': engine === 'edge' ? voice : 'google-' + voice,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (e) {
    return json({ error: 'TTS 服务异常：' + (e.message || '未知错误') }, 500, request, env);
  }
}

/* ==================== /api/tts/token（一次性短期令牌） ==================== */
async function handleTtsToken(request, env, auth) {
  const token = await signToken({ uid: auth.uid, username: auth.username, scope: 'tts' }, env, TTS_TOKEN_TTL_MS);
  return json({ token, expires_in: Math.floor(TTS_TOKEN_TTL_MS / 1000) }, 200, request, env);
}

/* ==================== /api/tts 流式版（GET） ==================== */
async function handleTTSStream(request, env) {
  // 独立鉴权：必须为 scope='tts' 的短期令牌
  const auth = await verifyAuth(request, env);
  if (!auth || auth.scope !== 'tts') {
    return json({ error: 'Unauthorized' }, 401, request, env);
  }

  const url = new URL(request.url);
  const text = String(url.searchParams.get('text') || '').trim();
  if (!text) return json({ error: 'text empty' }, 400, request, env);
  if (text.length > 3000) return json({ error: 'text too long' }, 400, request, env);

  const voice = String(url.searchParams.get('voice') || TTS_DEFAULT_VOICE);
  const speed = Number(url.searchParams.get('speed') || 1);
  const ratePct = Number.isFinite(speed) ? Math.round((speed - 1) * 100) : 0;
  const rate = (ratePct >= 0 ? '+' : '') + ratePct + '%';

  // ★ 握手先于 200：失败直接 502 JSON，前端能拿到明确错误
  let ws;
  try {
    ws = await openEdgeWs(15_000);
  } catch (e) {
    const msg = e && e.name === 'AbortError' ? '握手超时' : (e && e.message) || '未知错误';
    return json({ error: 'TTS 握手失败：' + msg }, 502, request, env);
  }

  // 握手成功才返回 200 音频流
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();

  (async () => {
    try {
      await pumpEdgeWs({ ws, text, voice, rate, writer, signal: request.signal });
    } catch (e) {
      console.error('TTS 流式合成失败：', String(e.name||'Error'));
    } finally {
      try { await writer.close(); } catch (e) {}
    }
  })();

  return new Response(readable, {
    headers: {
      ...corsHeaders(),
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'none',
      'Cache-Control': 'public, max-age=3600',
      'X-TTS-Engine': 'edge-stream',
    },
  });
}

// 流式推帧：ws 已完成握手，这里只负责发 ssml + 把音频帧写入 writer
async function pumpEdgeWs({ ws, text, voice, rate, writer, signal, timeoutMs = 60_000 }) {
  let closed = false;
  let writeChain = Promise.resolve();
  const push = (chunk) => {
    writeChain = writeChain.then(async () => {
      if (closed) return;
      try {
        await writer.write(chunk);
      } catch (e) {
        closed = true;
        try { ws.close(); } catch (_) {}
      }
    });
    return writeChain;
  };

  const onAbort = () => {
    closed = true;
    try { ws.close(); } catch (e) {}
  };
  if (signal) {
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  await new Promise((resolve, reject) => {
    let settled = false;
    let pending = 0;
    let wsClosed = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { ws.close(); } catch (e) {}
      reject(new Error('合成超时'));
    }, timeoutMs);

    const finish = () => {
      if (settled) return;
      if (!wsClosed || pending > 0) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };

    const handleBytes = (buf) => {
      if (buf.length < 2) return;
      const headerLen = (buf[0] << 8) | buf[1];
      const header = new TextDecoder().decode(buf.subarray(2, 2 + headerLen));
      const m = header.match(/Path:\s*(\S+)/);
      if (m && m[1] !== 'audio') return;
      const audio = buf.subarray(2 + headerLen);
      if (audio.length) push(audio);
    };

    ws.addEventListener('message', (ev) => {
      const data = ev.data;
      if (typeof data === 'string') {
        if (data.indexOf('Path:turn.end') !== -1) {
          try { ws.close(); } catch (e) {}
        }
        return;
      }
      if (data && typeof data.arrayBuffer === 'function' && typeof data.byteLength === 'number') {
        pending++;
        data.arrayBuffer()
          .then((ab) => handleBytes(new Uint8Array(ab)))
          .catch(() => {})
          .finally(() => { pending--; finish(); });
        return;
      }
      handleBytes(new Uint8Array(data));
    });

    ws.addEventListener('close', () => { wsClosed = true; finish(); });
    ws.addEventListener('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('WebSocket 错误'));
    });

    try {
      const ts = ttsTimestamp();
      ws.send(
        `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
        JSON.stringify({
          context: {
            synthesis: {
              audio: {
                metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'false' },
                outputFormat: TTS_OUTPUT_FORMAT,
              },
            },
          },
        }) + '\r\n'
      );

      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'>` +
        `<voice name='${escapeSsml(voice)}'><prosody rate='${escapeSsml(rate || '+0%')}'>${escapeSsml(text)}</prosody></voice>` +
        `</speak>`;
      ws.send(
        `X-RequestId:${crypto.randomUUID().replace(/-/g, '')}\r\n` +
        `Content-Type:application/ssml+xml\r\n` +
        `X-Timestamp:${ts}Z\r\n` +
        `Path:ssml\r\n\r\n${ssml}`
      );
    } catch (e) {
      settled = true;
      clearTimeout(timer);
      reject(e);
    }
  });

  await writeChain;
}

/* ==================== Chat 核心逻辑（保持不变） ==================== */
/* ==================== InstaBox 租约：事件驱动续租 ==================== */
// 官方接口：PUT /v1/machines/{id}/activity-leases/{lease} body {ttlSeconds}
// （旧代码里的 POST /machines/{id}/extend 是 404 route not found，一直静默失败）
const IB_BASE = 'https://api.instabox.sh/v1';
const IB_LEASE_TTL_DEFAULT = 3600;      // 秒，官方上限；事件驱动下留足 1 小时空闲容忍
const IB_LEASE_MIN_GAP_MS = 5 * 60 * 1000; // 同一台机器 5 分钟内不重复续
const IB_LEASE_NAME = 'keepalive';

// 续租状态按「机器 + key」分槽。以前是 isolate 级单例，所有人共用一台机器的假设；
// 现在一人一台，A 的续租不能把 B 的节流掉，否则 B 的机器会自己冷却。
const ibLeaseState = new Map();
function ibLeaseSlot(id) {
  let s = ibLeaseState.get(id);
  if (!s) { s = { at: 0, failAt: 0, task: null }; ibLeaseState.set(id, s); }
  return s;
}

async function ibFetch(url, opts, timeoutMs = 9000) {
  return fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
}

// 续租一次。只认调用方传进来的 box（用户自己的 key + 机器），不再读任何环境变量。
async function ensureInstaboxLease(env, trigger, box) {
  const key = String((box && box.key) || '').trim();
  if (!key) return { ok: false, reason: 'no_key' };
  const mid0 = String((box && box.machine) || '').trim();
  const slot = ibLeaseSlot(mid0 || ('k:' + key.slice(-8)));

  const now = Date.now();
  if (now - slot.at < IB_LEASE_MIN_GAP_MS) {
    return { ok: true, cached: true, next_in_ms: IB_LEASE_MIN_GAP_MS - (now - slot.at) };
  }
  if (slot.task) return slot.task;
  // 失败退避：冷却期/无权限时别每条消息都去撞接口
  if (!slot.at && Date.now() - slot.failAt < 60 * 1000) {
    return { ok: false, reason: 'backoff' };
  }

  slot.task = (async () => {
    const leaseName = IB_LEASE_NAME;
    const ttl = IB_LEASE_TTL_DEFAULT;
    const headers = {
      'X-API-Key': key,
      'Content-Type': 'application/json',
      'User-Agent': 'yaonet-ai-worker/1.0',
    };

    let mid = mid0;
    if (!mid) {
      try {
        const r = await ibFetch(`${IB_BASE}/machines`, { headers });
        const j = await r.json().catch(() => null);
        const list = (j && (j.data || j.machines)) || j || [];
        const first = Array.isArray(list) ? list[0] : null;
        mid = (first && (first.id || first.machine_id)) || '';
      } catch (e) {
        return { ok: false, reason: 'list_failed: ' + ((e && e.message) || e) };
      }
    }
    if (!mid) return { ok: false, reason: 'no_machine' };

    const putLease = async () => {
      const r = await ibFetch(
        `${IB_BASE}/machines/${encodeURIComponent(mid)}/activity-leases/${encodeURIComponent(leaseName)}`,
        { method: 'PUT', headers, body: JSON.stringify({ ttlSeconds: ttl }) },
      );
      const text = await r.text().catch(() => '');
      return { ok: r.ok, status: r.status, text };
    };

    try {
      let r = await putLease();

      // 机器被挂起/停掉时，续租无效：唤醒后重试一次（最多等 10 秒）
      if (r.status === 409 && /not_running|suspended|stopped|cooldown/i.test(r.text)) {
        await ibFetch(`${IB_BASE}/machines/${encodeURIComponent(mid)}/resume`, {
          method: 'POST',
          headers: { ...headers, 'Idempotency-Key': `lease-${mid}-${Date.now()}` },
        }).catch(() => {});
        for (let i = 0; i < 5; i++) {
          await new Promise((done) => setTimeout(done, 2000));
          try {
            const st = await ibFetch(`${IB_BASE}/machines/${encodeURIComponent(mid)}`, { headers });
            const sj = await st.json().catch(() => null);
            const state = (sj && (sj.state || (sj.data && sj.data.state))) || '';
            if (state === 'running') break;
          } catch (e) {}
        }
        r = await putLease();
      }

      if (r.ok) {
        slot.at = Date.now();
        console.log(`[instabox] lease ok machine=${logTag(mid)} ttl=${ttl} trigger=${trigger || '-'}`);
        return { ok: true, via: 'lease', status: r.status, trigger: trigger || '', machine: mid, lease: leaseName, ttl };
      }

      if (r.status === 404 || r.status === 405) {
        const ext = await ibFetch(`${IB_BASE}/machines/${encodeURIComponent(mid)}/extend`, {
          method: 'POST', headers, body: JSON.stringify({ duration: 28800 }),
        });
        const etext = await ext.text().catch(() => '');
        if (ext.ok) {
          slot.at = Date.now();
          return { ok: true, via: 'extend', status: ext.status, machine: mid };
        }
        return { ok: false, status: ext.status, body: etext.slice(0, 160) };
      }

      slot.failAt = Date.now();
      console.log(`[instabox] lease fail machine=${logTag(mid)} status=${r.status} body_len=${String(r.text || '').length}`);
      return { ok: false, status: r.status, body: r.text.slice(0, 160) };
    } catch (e) {
      slot.failAt = Date.now();
      return { ok: false, reason: (e && e.message) || String(e) };
    }
  })().finally(() => { slot.task = null; });

  return slot.task;
}

/* ==================== 用户体系 ==================== */
// 单账号时代只有 LOGIN_USERNAME / LOGIN_PASSWORD 两个环境变量，其实是个共享口令；
// 现在改成查 users 表。密码走 PBKDF2-SHA256（WebCrypto 自带），存 pbkdf2$iter$salt$hash。
let userSchemaReady = false;
const DEFAULT_USER_QUOTA = 200000;      // 新用户默认月度 token 额度；env.DEFAULT_USER_QUOTA 可覆盖。语义：-1 = 不限，0 = 不给额度，正数 = 上限

function b64(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }
function unb64(s) { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }
function randHex(len) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function pbkdf2Hash(password, saltBuf, iter) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBuf, iterations: iter, hash: 'SHA-256' }, key, 256);
  return b64(bits);
}
async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const iter = 100000;
  return ['pbkdf2', iter, b64(salt), await pbkdf2Hash(password, salt, iter)].join('$');
}
async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iter = Number(parts[1]) || 0;
  if (iter < 1000) return false;
  const h = await pbkdf2Hash(password, unb64(parts[2]), iter);
  return timingSafeEqual(h, parts[3]);
}
function monthKey(ts) {
  const d = new Date(ts == null ? Date.now() : ts);
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

async function ensureUserSchema(env) {
  if (userSchemaReady) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    pass_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'pending',
    quota_tokens INTEGER NOT NULL DEFAULT 0,
    quota_requests INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    last_login INTEGER,
    month_key TEXT,
    month_tokens INTEGER NOT NULL DEFAULT 0,
    month_requests INTEGER NOT NULL DEFAULT 0,
    ai_key TEXT,
    ai_base TEXT,
    ai_model TEXT,
    ai_proto TEXT,
    ib_key TEXT,
    ib_machine TEXT
  )`).run();
  // 新部署时库可能是空的：先把基础表补出来（线上已有则跳过，不会动现有数据）
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, title TEXT, created_at INTEGER, updated_at INTEGER, user_id TEXT
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL, role TEXT NOT NULL,
    content TEXT, reasoning_content TEXT, tool_calls TEXT, image_data TEXT,
    created_at INTEGER, size_bytes INTEGER DEFAULT 0, agent_mode INTEGER DEFAULT 0,
    run_id TEXT, user_id TEXT
  )`).run();
  for (const col of ['size_bytes INTEGER DEFAULT 0', 'agent_mode INTEGER DEFAULT 0', 'run_id TEXT']) {
    try { await env.DB.prepare(`ALTER TABLE messages ADD COLUMN ${col}`).run(); } catch (e) {}
  }
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS storage_stats (id INTEGER PRIMARY KEY, total_bytes INTEGER DEFAULT 0)`).run();
  try { await env.DB.prepare('ALTER TABLE storage_stats ADD COLUMN event_bytes INTEGER DEFAULT 0').run(); } catch (e) {}
  await env.DB.prepare('INSERT OR IGNORE INTO storage_stats (id, total_bytes) VALUES (1, 0)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_messages_session ON messages (session_id, id)').run();

  // SQLite 的 ADD COLUMN 没有 IF NOT EXISTS，只能吞异常
  for (const t of ['sessions', 'agent_runs', 'messages']) {
    try { await env.DB.prepare(`ALTER TABLE ${t} ADD COLUMN user_id TEXT`).run(); } catch (e) {}
  }
  for (const col of ['quota_requests INTEGER NOT NULL DEFAULT 0', 'ai_key TEXT', 'ai_base TEXT', 'ai_model TEXT', 'ai_proto TEXT', 'ib_key TEXT', 'ib_machine TEXT']) {
    try { await env.DB.prepare(`ALTER TABLE users ADD COLUMN ${col}`).run(); } catch (e) {}
  }
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS app_settings (
    k TEXT PRIMARY KEY,
    v TEXT NOT NULL
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS invites (
    code TEXT PRIMARY KEY,
    created_by TEXT,
    created_at INTEGER,
    used_by TEXT,
    used_at INTEGER,
    expires_at INTEGER,
    note TEXT
  )`).run();
  try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, updated_at)').run(); } catch (e) {}
  try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_runs_user ON agent_runs (user_id)').run(); } catch (e) {}

  // 首次启动：把原来的单账号提拔成管理员，历史数据全部挂到它名下
  const n = Number((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first() || {}).n || 0);
  if (!n) {
    const uname = String(env.LOGIN_USERNAME || '').trim();
    const pwd = String(env.LOGIN_PASSWORD || '');
    if (uname && pwd) {
      await env.DB.prepare('INSERT INTO users (id, username, pass_hash, role, status, quota_tokens, quota_requests, created_at) VALUES (?,?,?,?,?,?,?,?)')
        .bind('u_' + randHex(8), uname, await hashPassword(pwd), 'admin', 'active', -1, 0, Date.now()).run();
    }
  }
  const admin = await env.DB.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1").first();
  if (admin && admin.id) {
    try { await env.DB.prepare('UPDATE sessions SET user_id = ? WHERE user_id IS NULL').bind(admin.id).run(); } catch (e) {}
    try { await env.DB.prepare('UPDATE agent_runs SET user_id = ? WHERE user_id IS NULL').bind(admin.id).run(); } catch (e) {}
    try { await env.DB.prepare('UPDATE messages SET user_id = ? WHERE user_id IS NULL').bind(admin.id).run(); } catch (e) {}
  }
  userSchemaReady = true;
}

/* ---- 用户自带密钥（AES-GCM 加密后落库，接口只回显尾号） ---- */
async function secretAesKey(env) {
  const raw = String(env.AUTH_SECRET || 'fallback-key');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('yaonet-user-secret:' + raw));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
async function encryptSecret(env, plain) {
  const text = String(plain || '').trim();
  if (!text) return '';
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await secretAesKey(env), new TextEncoder().encode(text));
  return 'v1:' + b64(iv) + ':' + b64(ct);
}
async function decryptSecret(env, blob) {
  if (!blob) return '';
  const p = String(blob).split(':');
  if (p.length !== 3 || p[0] !== 'v1') return '';
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p[1]) }, await secretAesKey(env), unb64(p[2]));
    return new TextDecoder().decode(pt);
  } catch (e) { return ''; }
}
function tailOf(s) { const v = String(s || ''); return v ? '…' + v.slice(-4) : ''; }

/* ---- 平台自带模型的协议（后台可改，环境变量兜底） ----
   管理的是“系统自己的 key 走哪种协议”，与每个用户 BYOK 自选的协议相互独立。 */
const PROTO_KEYS = ['platform_ai_proto'];
async function platformProto(env) {
  const saved = await getSetting(env, 'platform_ai_proto', '');
  if (saved) return normalizeProto(saved);
  return normalizeProto(env.PLATFORM_AI_PROTO || env.AI_PROTO);
}

/* ---- 站点级设置（注册策略等），存 app_settings ---- */
const REG_MODES = ['closed', 'approval', 'open'];
async function getSetting(env, key, def) {
  try {
    const row = await env.DB.prepare('SELECT v FROM app_settings WHERE k = ?').bind(key).first();
    return row && row.v != null ? String(row.v) : def;
  } catch (e) { return def; }
}
async function setSetting(env, key, val) {
  await env.DB.prepare('INSERT INTO app_settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
    .bind(key, String(val)).run();
}

// 会话归属：找不到 session 或不是本人 → 统一 403，不暴露“存在但不是你的”
async function assertSessionOwner(env, sessionId, uid) {
  if (!uid) return false;
  const row = await env.DB.prepare('SELECT user_id FROM sessions WHERE id = ?').bind(sessionId).first();
  if (!row) return false;
  return !row.user_id || row.user_id === uid;   // 无归属的老数据放行（已被迁移认领）
}

async function currentUser(env, auth) {
  if (!auth || !auth.uid) return null;
  return await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(auth.uid).first();
}

// 用户自带模型 key 时，额度归他自己的上游账户管，我们只记账不拦截
async function userOwnAiKey(env, u) {
  if (!u || !u.ai_key) return '';
  return await decryptSecret(env, u.ai_key);
}

async function checkUserQuota(env, auth) {
  const u = await currentUser(env, auth);
  if (!u) return { ok: false, msg: '账号不存在，请重新登录' };
  if (u.status !== 'active') return { ok: false, msg: '账号状态异常，请联系管理员' };
  if (await userOwnAiKey(env, u)) return { ok: true, byok: true, user: u };

  const mk = monthKey();
  const qTokens = Number(u.quota_tokens || 0);
  const qReq = Number(u.quota_requests || 0);
  const usedTokens = u.month_key === mk ? Number(u.month_tokens || 0) : 0;
  const usedReq = u.month_key === mk ? Number(u.month_requests || 0) : 0;

  if (qTokens === 0 && qReq === 0) return { ok: false, msg: '管理员还没有给你分配额度，先联系管理员开一下' };
  if (qTokens > 0 && usedTokens >= qTokens) return { ok: false, msg: `本月 token 额度已用完（${usedTokens} / ${qTokens}），下月 1 日重置` };
  if (qReq > 0 && usedReq >= qReq) return { ok: false, msg: `本月请求次数已用完（${usedReq} / ${qReq}），下月 1 日重置` };
  return { ok: true, byok: false, user: u };
}

// 记一次调用。tokens 是估算值（见 estimateTokens），月度键变了就归零重算
async function chargeUserTokens(env, uid, tokens) {
  if (!uid) return;
  const mk = monthKey();
  const t = Math.max(0, Math.round(tokens || 0));
  try {
    await env.DB.prepare(`UPDATE users SET
        month_tokens = CASE WHEN month_key = ? THEN month_tokens + ? ELSE ? END,
        month_requests = CASE WHEN month_key = ? THEN month_requests + 1 ELSE 1 END,
        month_key = ?
      WHERE id = ?`).bind(mk, t, t, mk, mk, uid).run();
  } catch (e) {}
}

// 没有上游 usage 可依赖（流式默认不返回），按字符数估算：中英混排 ≈ 0.6 token/字符
function estimateTokens(...texts) {
  let chars = 0;
  for (const t of texts) if (t) chars += String(t).length;
  return Math.max(1, Math.ceil(chars * 0.6));
}

/* ==================== 持久等待的运行状态 ==================== */
let agentRunTableReady = false;
let lastAgentEventCleanupAt = 0;
// 同一个 run 只允许一个实例在跑：agent_runs.owner 是实例租约。
// updated_at 超过 RUN_LEASE_MS 没被心跳刷新，视为上一个实例已经死了，允许接管。
const RUN_LEASE_MS = 180000;
// 把 Workflow 实例 id 记进 agent_runs。以前只改 DB 状态、拿不到实例，
// 取消以后后台还在跑，界面却显示已停。
async function wfRemember(env, runId, inst) {
  try {
    const wid = String((inst && inst.id) || '');
    if (!wid) return;
    await env.DB.prepare('UPDATE agent_runs SET wf_id = ? WHERE id = ?').bind(wid, runId).run();
  } catch (e) {}
}

// 真正掐断：按 run 找回实例调 terminate，失败不抛（实例可能已回收）。
async function wfTerminateRun(env, runId) {
  try {
    if (!env.AGENT_WORKFLOW) return false;
    const row = await env.DB.prepare('SELECT wf_id FROM agent_runs WHERE id = ?').bind(runId).first();
    const wid = row && row.wf_id;
    if (!wid) return false;
    const inst = await env.AGENT_WORKFLOW.get(wid);
    await inst.terminate();
    return true;
  } catch (e) {
    return false;
  }
}

// 回收僵尸：状态还挂着 running 但心跳早停的，判成 error。
// 超过 3 分钟租约仍写 running 的行，界面会永远显示"还在执行"。
async function reapStaleRuns(env) {
  try {
    await env.DB.prepare("UPDATE agent_runs SET status = 'error', updated_at = ? WHERE status = 'running' AND updated_at < ?")
      .bind(Date.now(), Date.now() - 6e5).run();
  } catch (e) {}
}

async function ensureAgentRunTable(env) {
  if (agentRunTableReady) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS agent_runs (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    status TEXT NOT NULL,
    state TEXT,
    wake_at INTEGER,
    created_at INTEGER,
    updated_at INTEGER,
    owner TEXT
  )`).run();
  try { await env.DB.prepare('ALTER TABLE agent_runs ADD COLUMN owner TEXT').run(); } catch (e) {}
  // 记录 Workflow 实例 id，取消任务时才拿得到实例去真正 terminate
  try { await env.DB.prepare('ALTER TABLE agent_runs ADD COLUMN wf_id TEXT').run(); } catch (e) {}
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS agent_events (
    run_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (run_id, seq)
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_agent_events_created ON agent_events (created_at)').run();
  agentRunTableReady = true;
}

// 事件行只用于“运行中把 SSE 事件转给浏览器”，落库消息在 messages 里，
// 所以完成后没必要永久保留。默认保留 7 天，避免 D1 行数/存储无上限增长。
async function cleanupAgentEvents(env, maxAgeMs = 7 * 24 * 60 * 60 * 1000) {
  try {
    await ensureAgentRunTable(env);
    const cutoff = Date.now() - maxAgeMs;
    const res = await env.DB.prepare(`DELETE FROM agent_events
      WHERE created_at < ?
      AND run_id NOT IN (
        SELECT id FROM agent_runs WHERE status IN ('queued', 'waiting', 'running')
      )`).bind(cutoff).run();
    const deleted = Number((res.meta && (res.meta.changes || res.meta.changed_rows)) || 0);
    if (deleted) console.log(`[agent-events-cleanup] deleted ${deleted} rows older than ${cutoff}`);
  } catch (e) {
    console.log(`[agent-events-cleanup] ${String((e && e.name) || 'Error')}`);
  }
}

// 不挂 Cron：每次真正发起 Agent 调用时顺手清理一次，最多一小时一次，
// 避免每个请求都执行 DELETE。
async function maybeCleanupAgentEvents(env) {
  const now = Date.now();
  if (now - lastAgentEventCleanupAt < 60 * 60 * 1000) return;
  lastAgentEventCleanupAt = now;
  await cleanupAgentEvents(env);
}

class RunSuperseded extends Error {
  constructor() { super('run superseded'); this.name = 'RunSuperseded'; }
}
function isRunSuperseded(e) { return e && e.name === 'RunSuperseded'; }

function stripStateImages(messages) {
  return (messages || []).map((m) => {
    if (!m || m._img) return null;
    if (Array.isArray(m.content)) {
      const parts = m.content.filter((p) => p && p.type !== 'image_url');
      if (!parts.length) return null;
      return { ...m, content: parts };
    }
    return m;
  }).filter(Boolean);
}

// 截图（以及工具输出里内联的图）一律不落库。一张 1280×720 的 PNG base64 就是 0.5–1.7 MB，
// 一次长任务几十张就能吃掉上百兆，而这些图对回放没有任何价值。
const KEEP_SHOT_EVENTS = 0;
function stripInlineBase64(text) {
  return String(text || '').replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '（图片数据不保存）');
}
async function appendAgentEvent(env, runId, seq, obj) {
  try {
    let payload = obj;
    if (payload && payload.image && payload.image.data) {
      payload = { ...payload, image: { ...payload.image, data: undefined, dropped: true } };
    }
    let data = JSON.stringify(payload);
    if (data.indexOf('base64,') !== -1) data = stripInlineBase64(data);
    await env.DB.prepare('INSERT OR REPLACE INTO agent_events (run_id, seq, data, created_at) VALUES (?, ?, ?, ?)')
      .bind(runId, seq, data, Date.now()).run();
  } catch (e) {
    console.log(`[workflow-event] write failed: ${String((e && e.name) || 'Error')}`);
  }
}

async function getRunStatus(env, runId) {
  try {
    const row = await env.DB.prepare('SELECT status FROM agent_runs WHERE id = ?').bind(runId).first();
    return row ? row.status : 'missing';
  } catch (e) { return 'error'; }
}

async function createWorkflowRun(env, runId, sessionId, stateObj, userId) {
  await ensureAgentRunTable(env);
  if (userId) { try { await env.DB.prepare('ALTER TABLE agent_runs ADD COLUMN user_id TEXT').run(); } catch (e) {} }
  const now = Date.now();
  const owner = crypto.randomUUID();
  // UPSERT 而不是 INSERT OR REPLACE：REPLACE 会整行删了重插，把 message_id 冲掉。
  await env.DB.prepare(`INSERT INTO agent_runs
    (id, session_id, status, state, wake_at, created_at, updated_at, owner, user_id)
    VALUES (?, ?, 'queued', ?, NULL, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET status = 'queued', state = excluded.state,
      updated_at = excluded.updated_at, owner = excluded.owner, user_id = excluded.user_id`)
    .bind(runId, sessionId, JSON.stringify(stateObj), now, now, owner, userId || null).run();
  return owner;
}

// run 归属：没有 user_id 的历史 run 视为管理员遗留，放行
async function assertRunOwner(env, runId, uid) {
  if (!uid) return true;
  try {
    const row = await env.DB.prepare('SELECT user_id FROM agent_runs WHERE id = ?').bind(runId).first();
    if (!row) return true;   // 由调用方自己处理 404
    return !row.user_id || row.user_id === uid;
  } catch (e) { return true; }
}

async function streamWorkflowRun(runId, env) {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  let closed = false;
  let busy = false;
  let cursor = 0;
  let sawDone = false;
  let lastPing = Date.now();

  const stop = () => {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    try { writer.close(); } catch (e) {}
  };
  writer.closed.catch(() => { closed = true; clearInterval(timer); });

  const tick = async () => {
    if (closed || busy) return;
    busy = true;
    try {
      const { results } = await env.DB.prepare('SELECT seq, data FROM agent_events WHERE run_id = ? AND seq > ? ORDER BY seq ASC LIMIT 50')
        .bind(runId, cursor).all();
      for (const row of (results || [])) {
        try { await writer.write(enc.encode('data: ' + String(row.data) + '\n\n')); } catch (e) { closed = true; clearInterval(timer); return; }
        cursor = Number(row.seq) || cursor;
        try {
          const evt = JSON.parse(row.data);
          if (evt && (evt.done === true)) sawDone = true;
        } catch (e) {}
      }
      if (sawDone) { stop(); return; }
      if (Date.now() - lastPing > 10000) {
        lastPing = Date.now();
        try { await writer.write(enc.encode('data: ' + JSON.stringify({ ping: Date.now() }) + '\n\n')); } catch (e) { closed = true; clearInterval(timer); return; }
      }
      const status = await getRunStatus(env, runId);
      if (['done', 'error', 'canceled'].includes(status)) {
        const { results: more } = await env.DB.prepare('SELECT seq, data FROM agent_events WHERE run_id = ? AND seq > ? ORDER BY seq ASC LIMIT 50')
          .bind(runId, cursor).all();
        if (!more || !more.length) {
          if (status === 'error') {
            try { await writer.write(enc.encode('data: ' + JSON.stringify({ error: '任务执行失败' }) + '\n\n')); } catch (e) {}
          }
          stop();
        }
      }
    } catch (e) {
      console.log(`[workflow-stream] ${String((e && e.name) || 'Error')}`);
    } finally {
      busy = false;
    }
  };

  const timer = setInterval(tick, 800);
  tick();
  return new Response(readable, { headers: { ...sseHeaders(), 'X-Accel-Buffering': 'no', 'Cache-Control': 'no-cache, no-transform' } });
}

async function saveRunState(env, runId, sessionId, stateObj) {
  await ensureAgentRunTable(env);
  const now = Date.now();
  // uid 是查用户自有密钥（LLM / InstaBox）的唯一线索。让出额度、等工具、内联保存
  // 这几条路都会重写 state，这里统一兜底，绝不能把 uid 抹成空。
  if (!stateObj.uid) {
    try {
      const r = await env.DB.prepare('SELECT user_id FROM agent_runs WHERE id = ?').bind(runId).first();
      if (r && r.user_id) stateObj.uid = r.user_id;
    } catch (e) {}
  }
  await env.DB.prepare(`INSERT INTO agent_runs
    (id, session_id, status, state, wake_at, created_at, updated_at, owner)
    VALUES (?, ?, 'waiting', ?, ?, ?, ?, NULL)
    ON CONFLICT(id) DO UPDATE SET status = 'waiting', state = excluded.state,
      wake_at = excluded.wake_at, updated_at = excluded.updated_at, owner = NULL`)
    .bind(runId, sessionId, JSON.stringify(stateObj), now, now, now).run();
}

// 抢占等待中的 run：成功返回本次执行的 owner（租约票据），失败返回 null。
async function claimRun(env, runId) {
  const owner = crypto.randomUUID();
  const res = await env.DB.prepare(`UPDATE agent_runs SET status = 'running', owner = ?, updated_at = ?
    WHERE id = ? AND status = 'waiting'`).bind(owner, Date.now(), runId).run();
  return Number((res.meta && (res.meta.changes || res.meta.changed_rows)) || 0) > 0 ? owner : null;
}

// 心跳：续租约，顺带确认自己还持有它（被接管会返回 false）。
async function touchRun(env, runId, owner) {
  try {
    const res = await env.DB.prepare(`UPDATE agent_runs SET updated_at = ?
      WHERE id = ? AND (owner = ? OR owner IS NULL)`).bind(Date.now(), runId, owner || '').run();
    return Number((res.meta && (res.meta.changes || res.meta.changed_rows)) || 0) > 0;
  } catch (e) { return true; }
}

async function finishRun(env, runId, status) {
  try {
    // 只在等待/运行态收尾，避免把 Workflow 已写好的终态覆盖回中间态
    await env.DB.prepare("UPDATE agent_runs SET status = ?, updated_at = ? WHERE id = ? AND status IN ('waiting','running')")
      .bind(status, Date.now(), runId).run();
  } catch (e) {}
}

async function handleAgentRunInfo(request, env, auth) {
  const url = new URL(request.url);
  const sessionId = String(url.searchParams.get('session_id') || '');
  if (!sessionId) return json({ error: 'missing session_id' }, 400, request, env);
  await ensureUserSchema(env);
  if (!(await assertSessionOwner(env, sessionId, auth && auth.uid))) return json({ error: '无权查看' }, 403, request, env);
  try {
    await ensureAgentRunTable(env);
    // 老库可能还没加 message_id 列：第一条失败就退回不带该列的查询，别整条接口 500
    let row = null;
    try {
      row = await env.DB.prepare(`SELECT id, status, created_at, updated_at, message_id
        FROM agent_runs WHERE session_id = ? ORDER BY updated_at DESC LIMIT 1`)
        .bind(sessionId).first();
    } catch (e) { row = null; }
    if (!row) {
      row = await env.DB.prepare(`SELECT id, status, created_at, updated_at
        FROM agent_runs WHERE session_id = ? ORDER BY updated_at DESC LIMIT 1`)
        .bind(sessionId).first();
    }
    return json({ run: row || null }, 200, request, env);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 500, request, env);
  }
}

async function handleAgentStream(request, env) {
  const url = new URL(request.url);
  const runId = String(url.searchParams.get('run_id') || '');
  if (!runId) return json({ error: 'missing run_id' }, 400, request, env);
  try {
    await ensureAgentRunTable(env);
    const row = await env.DB.prepare('SELECT id, session_id, status FROM agent_runs WHERE id = ?').bind(runId).first();
    if (!row) return json({ error: 'run_not_found' }, 404, request, env);
    return streamWorkflowRun(runId, env);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 500, request, env);
  }
}

// 增量拉事件（短轮询）。长 SSE 在免费版里每 0.8 秒一次 D1 查询，40 秒左右就会撞满单次
// invocation 的 subrequest 上限；拆成独立请求后，每次请求各自计数，也能用 after 游标只取增量。
async function handleAgentEvents(request, env, auth) {
  const url = new URL(request.url);
  const runId = String(url.searchParams.get('run_id') || '');
  const after = Number(url.searchParams.get('after') || 0) || 0;
  if (!runId) return json({ error: 'missing run_id' }, 400, request, env);
  await ensureUserSchema(env);
  if (!(await assertRunOwner(env, runId, auth && auth.uid))) return json({ error: '无权查看' }, 403, request, env);
  try {
    await ensureAgentRunTable(env);
    const { results } = await env.DB.prepare(
      'SELECT seq, data, created_at FROM agent_events WHERE run_id = ? AND seq > ? ORDER BY seq ASC LIMIT 120'
    ).bind(runId, after).all();
    const row = await env.DB.prepare('SELECT status FROM agent_runs WHERE id = ?').bind(runId).first();
    // 截图只在「运行中 → 跑完 60 秒内」这一段存活：前端拿到就成了浏览器里的 Blob，
    // 库里的图随后立刻删掉，事件表只留文字。没人来读就交给 10 分钟的事件清理兜底。
    const finished = row && /^(done|error)$/.test(String(row.status || ''));
    const now = Date.now();
    const keep = [];
    const kill = [];
    (results || []).forEach((r) => {
      let d = String(r.data || '');
      if (finished && d.indexOf('"image"') !== -1 && now - Number(r.created_at || 0) > 60000) {
        try {
          const o = JSON.parse(d);
          if (o && o.image) {
            // 新事件只有一个「截过屏」标记（live），几百字节，留着让前端出入口；
            // 老事件带 data / shot 的，60 秒后把像素和编号清掉。
            if (o.image.data || o.image.shot) {
              d = JSON.stringify({ image: { name: o.image.name, width: o.image.width, height: o.image.height, bytes: o.image.bytes, live: true } });
            }
          }
        } catch (e) {}
      }
      keep.push({ seq: Number(r.seq) || 0, data: d });
    });
    if (kill.length) {
      try {
        await env.DB.prepare(`DELETE FROM agent_events WHERE run_id = ? AND seq IN (${kill.map(() => '?').join(',')})`)
          .bind(runId, ...kill).run();
      } catch (e) {}
    }
    return json({
      events: keep,
      status: row ? String(row.status || '') : 'unknown',
    }, 200, request, env);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 500, request, env);
  }
}

async function handleAgentStatus(request, env, auth) {
  const url = new URL(request.url);
  const runId = String(url.searchParams.get('run_id') || '');
  if (!runId) return json({ error: 'missing run_id' }, 400, request, env);
  await ensureUserSchema(env);
  if (!(await assertRunOwner(env, runId, auth && auth.uid))) return json({ error: '无权查看' }, 403, request, env);
  try {
    await ensureAgentRunTable(env);
    await reapStaleRuns(env);
    const row = await env.DB.prepare('SELECT id, session_id, status, wake_at, updated_at FROM agent_runs WHERE id = ?')
      .bind(runId).first();
    if (!row) return json({ error: 'not_found' }, 404, request, env);
    return json({ run: row }, 200, request, env);
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500, request, env);
  }
}

async function handleAgentResume(request, env, ctx) {
  const token = String(request.headers.get('x-resume-token') || '');
  if (!(env.RESUME_TOKEN || env.AUTH_SECRET) || token !== String(env.RESUME_TOKEN || env.AUTH_SECRET)) {
    return json({ error: 'forbidden' }, 403, request, env);
  }
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const runId = String(body.run_id || '');
  if (!runId) return json({ error: 'missing run_id' }, 400, request, env);

  await ensureAgentRunTable(env);
  const row = await env.DB.prepare('SELECT * FROM agent_runs WHERE id = ?').bind(runId).first();
  if (!row) return json({ ok: true, skipped: 'not_found' }, 200, request, env);
  if (row.status !== 'waiting') return json({ ok: true, skipped: `status_${row.status}` }, 200, request, env);
  const leaseOwner = await claimRun(env, runId);
  if (!leaseOwner) return json({ ok: true, skipped: 'claimed' }, 200, request, env);

  // 恢复 = 起一个新的 AgentWorkflow 实例继续跑。
  // 不能在 HTTP 请求里内联跑 runAgent：那样会吃满这一个请求的 subrequest 配额，
  // 而且工具事件不落库、进度无法观测，等于把长任务塞回一个 30 秒的请求里。
  if (env.AGENT_WORKFLOW) {
    try {
      const __wfLease = await env.AGENT_WORKFLOW.create({ params: { runId, owner: leaseOwner } });
      await wfRemember(env, runId, __wfLease);
      return json({ ok: true, run_id: runId, restarted: 'workflow' }, 200, request, env);
    } catch (e) {
      await finishRun(env, runId, 'error');
      return json({ error: `重启 Workflow 失败：${(e && e.message) || e}` }, 500, request, env);
    }
  }

  let state;
  try { state = JSON.parse(row.state || '{}'); } catch (e) { state = {}; }
  if (!state.uid && row.user_id) state.uid = row.user_id;
  const sessionId = state.sessionId || row.session_id;
  const model = state.model || env.AI_MODEL;
  const searchEnabled = state.searchEnabled !== false;
  const agentMode = state.agentMode === true;
  const messages = Array.isArray(state.messages) ? state.messages : [];
  if (!messages.length) {
    await finishRun(env, runId, 'error');
    return json({ error: 'empty_state' }, 500, request, env);
  }

  let acc = String(state.acc || '');
  let rAcc = String(state.rAcc || '');
  let tCalls = Array.isArray(state.tCalls) ? state.tCalls : [];
  let timeline = Array.isArray(state.timeline) ? state.timeline : [];
  let curThink = null;
  const signal = new AbortController().signal;

  // 恢复后的循环如果再遇到长等待，重新挂一个 Workflow，然后退出本次恢复。
  const onDurableWait = async (seconds, convo, call) => {
    const pendingText = `已等待 ${seconds} 秒（由 Workflow 计时）。继续下一步，并自行确认效果。`;
    const pendingTool = [...timeline].reverse().find((x) => x.type === 'tool' && x.id === (call && call.id));
    if (pendingTool) { pendingTool.status = 'done'; pendingTool.result = pendingText; }
    await saveRunState(env, runId, sessionId, {
      v: 1, runId, sessionId, model, searchEnabled, agentMode,
      messages: stripStateImages(convo), acc, rAcc, tCalls, timeline,
    });
    if (!env.WAIT_WORKFLOW) {
      await new Promise((r) => setTimeout(r, Math.max(0, seconds) * 1000));
      return;
    }
    await env.WAIT_WORKFLOW.create({ params: { runId, seconds } });
    throw new RunSuperseded();
  };

  try {
    await runAgent(messages, env, ctx, () => {}, signal, model, searchEnabled, agentMode,
      (d) => { acc += d; },
      (r) => {
        rAcc += r;
        if (!curThink) { curThink = { type: 'reasoning', text: '' }; timeline.push(curThink); }
        curThink.text += r;
      },
      (t) => { tCalls.push(t); curThink = null; timeline.push({ type: 'tool', ...t }); },
      (td) => {
        const b = [...timeline].reverse().find((x) => x.type === 'tool' && x.id === td.id);
        if (b) {
          const rr = String(td.result || '');
          b.status = td.status;
          b.result = rr.length > 2000 ? rr.slice(0, 2000) + '…（已截断，原文只保留在当轮）' : rr;
        }
      },
      onDurableWait,
      { uid: String(state.uid || '') }
    );
    if (acc.trim() || rAcc.trim() || tCalls.length) {
      try {
        await insertAssistantMessage(env, sessionId, acc || '', rAcc || '', JSON.stringify({ v: 2, tools: tCalls, timeline }), agentMode, runId);
      } catch (e) {
        console.log('[insert] durable failed err=' + String((e && e.name) || 'Error'));
      }
    }
    finishLog({ stage: 'done', src: 'workflow', run: logTag(runId), sid: logTag(sessionId),
      tools: tCalls.length, acc: String(acc || '').length, think: String(rAcc || '').length });
    await finishRun(env, runId, 'done');
    return json({ ok: true, run_id: runId, done: true }, 200, request, env);
  } catch (e) {
    if (isRunSuperseded(e)) {
      // 状态已经回到 waiting，下一个 WaitWorkflow 会再次回调。
      return json({ ok: true, run_id: runId, rescheduled: true }, 200, request, env);
    }
    finishLog({ stage: 'error', src: 'workflow', run: logTag(runId), sid: logTag(sessionId),
      tools: tCalls.length, acc: String(acc || '').length, err: String((e && e.name) || 'Error'), ok: false });
    await finishRun(env, runId, 'error');
    return json({ ok: false, run_id: runId, error: String((e && e.message) || e) }, 500, request, env);
  }
}

async function handleChat(request, env, auth, ctx) {
  const cl = Number(request.headers.get('content-length') || 0);
  if (cl > MAX_BODY_BYTES) return json({ error: '请求体过大' }, 413, request, env);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400, request, env); }

  const sessionId = String(body.session_id || '');
  if (!sessionId) return json({ error: '缺少 session_id' }, 400, request, env);

  await ensureUserSchema(env);
  if (!(await assertSessionOwner(env, sessionId, auth && auth.uid))) {
    return json({ error: '无权使用这个会话' }, 403, request, env);
  }
  const quota = await checkUserQuota(env, auth);
  if (!quota.ok) return json({ error: quota.msg, code: 'quota' }, 429, request, env);

  const me = quota.user;
  const ownAiKey = quota.byok ? String(me.ai_key ? await decryptSecret(env, me.ai_key) : '') : '';
  // 自带 key 就整套换成他的上游（base/model 可单独覆盖），额度归他自己
  const envProto = await platformProto(env);
  const genv = ownAiKey
    ? { ...env, AI_API_KEY: ownAiKey, AI_BASE_URL: me.ai_base || env.AI_BASE_URL, AI_MODEL: me.ai_model || env.AI_MODEL, AI_PROTO: (String(me.ai_proto || '').trim() ? normalizeProto(me.ai_proto) : envProto) }
    : { ...env, AI_PROTO: envProto };
  // 自带 InstaBox 的用户走自己的机器，不共享平台那台
  const ownBox = me.ib_key ? { key: await decryptSecret(env, me.ib_key), machine: me.ib_machine || '' } : null;

  const allowed = String(env.AVAILABLE_MODELS || env.AI_MODEL || '').split(',').map((s) => s.trim()).filter(Boolean);
  const reqModel = String(body.model || '').trim();
  const model = ownAiKey
    ? (me.ai_model || reqModel || String(genv.AI_MODEL || ''))
    : (allowed.includes(reqModel) ? reqModel : (env.AI_MODEL || allowed[0]));

  const searchEnabled = body.search_enabled !== false;
  const agentMode = body.agent_mode === true;

  const raw = Array.isArray(body.messages) ? body.messages : [];

  // 追问：客户端只带 quote_id，原文在这里按 id 回查（限定同会话，顺便防越权读别人的消息）。
  // 查到就把引用块拼进这条 user 消息的正文，模型看到的是「引用 + 问题」；查不到就当没引用。
  await ensureQuoteColumns(env);
  const lastRawUser = [...raw].reverse().find((m) => m && m.role === 'user');
  // 落库只存用户真正打的问题，引用正文由 quote_id + 预览表达
  const rawLastText = extractText((lastRawUser && lastRawUser.content) || '');
  let curQuoteId = 0;
  let curQuotePreview = '';
  const quoteIds = [...new Set(raw.filter((m) => m && Number(m.quote_id) > 0).map((m) => Number(m.quote_id)))];
  if (quoteIds.length) {
    let qrows = [];
    try {
      const qr = await env.DB.prepare(
        `SELECT id, role, content FROM messages WHERE session_id = ? AND id IN (${quoteIds.map(() => '?').join(',')})`
      ).bind(sessionId, ...quoteIds).all();
      qrows = qr.results || [];
    } catch (e) { qrows = []; }
    const qmap = new Map(qrows.map((r) => [Number(r.id), r]));
    let budget = 8000;   // 引用正文总预算，避免长会话里把上下文塞爆
    raw.forEach((m) => {
      if (!m || !m.quote_id) return;
      const q = qmap.get(Number(m.quote_id));
      // 原消息被删了：退回客户端带的 60 字预览，别让追问变成没有上下文的一句话
      const qText = q ? extractText(q.content || '').trim() : String(m.quote_preview || '').trim();
      if (!qText) return;
      let capped = qText.length > 2000 ? qText.slice(0, 2000) + '…' : qText;
      if (capped.length > budget) capped = capped.slice(0, Math.max(0, budget)) + '…';
      budget -= capped.length;
      if (budget <= 0 && m !== lastRawUser) return;
      const block = '【引用·' + (q ? (q.role === 'user' ? '我之前的消息' : '你之前的回复') : '已删除的消息片段') + '】\n' +
        capped.split('\n').map((l) => '> ' + l).join('\n') + '\n\n';
      if (typeof m.content === 'string') m.content = block + m.content;
      else if (Array.isArray(m.content)) {
        const tp = m.content.find((p) => p && p.type === 'text');
        if (tp) tp.text = block + (tp.text || '');
      }
      if (m === lastRawUser) {
        curQuoteId = Number(m.quote_id);
        curQuotePreview = qText.slice(0, 60);
      }
    });
  }

  const normalized = normalizeMessages(raw);
  if (!normalized.length) return json({ error: 'Empty messages' }, 400, request, env);

  const lastUser = [...normalized].reverse().find((m) => m.role === 'user');
  if (!lastUser) return json({ error: 'No user message' }, 400, request, env);

  const userText = rawLastText || extractText(lastUser.content);
  const userImages = extractImages(lastUser.content);

  // 沙箱只认用户自己填的凭据，没有就没有 Agent
  if (agentMode && !ownBox) {
    return json({ error: 'client_offline', hint: '还没有配置你自己的 InstaBox，去「账户」里填 Key 和机器 ID' }, 503, request, env);
  }

  // 事件驱动续租：只要有人发起对话就把租约续上，内部 5 分钟节流；失败不影响回复
  if (ownBox) {
    const leaseTask = ensureInstaboxLease(env, 'chat', ownBox).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(leaseTask);
  }

  // 空消息也要在历史里留一句人话，别让聊天记录出现没有内容的空气泡
  const userTextForStore = String(userText || '').trim()
    ? userText
    : (userImages.length > 0 ? '（我发送了图片，没有附带文字）' : '（用户没有发送任何消息）');
  await insertMessage(env, sessionId, 'user', userTextForStore, userImages.length > 0 ? JSON.stringify(userImages) : null, curQuoteId, curQuotePreview);
  const count = await env.DB.prepare('SELECT COUNT(*) as n FROM messages WHERE session_id = ?').bind(sessionId).first();
  if (count && count.n === 1 && userText.trim()) {
    await env.DB.prepare('UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?').bind(userText.trim().slice(0, 30), Date.now(), sessionId).run();
  } else {
    await env.DB.prepare('UPDATE sessions SET updated_at = ? WHERE id = ?').bind(Date.now(), sessionId).run();
  }

  // Agent 模式：整个循环交给 Workflow，Worker 只负责把 D1 事件转成 SSE。
  // 这样断开发生在 LLM 调用、工具执行、wait 睡眠中的任意位置，都不依赖
  // HTTP 请求存活的 30 秒窗口。
  if (agentMode && env.AGENT_WORKFLOW) {
    const cleanHistory = normalized.filter(m => m.role !== 'system');
    let sysMsg = AGENT_SYSTEM_PROMPT + '\n\n' + buildToolCatalog(resolveActiveTools(true, searchEnabled));
    const wfMessages = [{ role: 'system', content: sysMsg }, ...trimHistoryImages(cleanHistory)];
    const runId = crypto.randomUUID();
    // 只带 uid，不带密钥：run state 会落到 D1，密钥必须留在 users 表里加密存
    const runOwner = await createWorkflowRun(env, runId, sessionId, {
      v: 1, runId, sessionId, model, searchEnabled, agentMode: true, uid: auth.uid,
      messages: wfMessages, acc: '', rAcc: '', tCalls: [], timeline: [],
    }, auth && auth.uid);
    try {
      const __wfRun = await env.AGENT_WORKFLOW.create({ params: { runId, owner: runOwner } });
      await wfRemember(env, runId, __wfRun);
    } catch (e) {
      await finishRun(env, runId, 'error');
      return json({ error: `Workflow 启动失败：${(e && e.message) || e}` }, 500, request, env);
    }
    if (ctx && ctx.waitUntil) ctx.waitUntil(maybeCleanupAgentEvents(env));
    else maybeCleanupAgentEvents(env).catch(() => {});
    return streamWorkflowRun(runId, env);
  }

  // 非 Agent 模式：保留原来的请求内流式路径。
  // 关键：任务的生命周期不再绑定前端连接。页面关掉/网络断开时继续跑，
  // 只有显式调用 /api/chat/cancel 才会中止。
  const runCtl = new AbortController();
  const signal = runCtl.signal;
  activeRuns.set(sessionId, runCtl);
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  let writeChain = Promise.resolve();
  let closed = false;

  const emit = (obj) => {
    writeChain = writeChain.then(async () => {
      if (closed) return;
      try { await writer.write(enc.encode('data: ' + JSON.stringify(obj) + '\n\n')); } catch (e) { closed = true; }
    });
    return writeChain;
  };

  // 工具执行期间可能长时间没有事件；每 10 秒发一次心跳，避免 SSE 空闲被边缘掐断
  const heartbeat = setInterval(() => { if (!closed) emit({ ping: Date.now() }); }, 10000);

  const runTask = (async () => {
    let acc = ''; let rAcc = ''; let tCalls = [];
    // 时间线：按真实发生顺序记录「思考段 → 工具 → 思考段」，刷新后不再把工具全挤到最后
    const timeline = [];
    let textSinceTool = '';
    let curThink = null;
    let success = false;
    const runId = crypto.randomUUID();
    let durableUsed = false;

    // 长等待时把“等待点之前”的完整状态落库，再交给 WaitWorkflow 计时。
    // 本 Worker 活着就一直等到点并抢 claim 继续；如果它被断开回收，
    // Workflow 醒来后回调 /api/agent/resume，由新 Worker 接着跑。
    const onDurableWait = async (seconds, convo, call) => {
      durableUsed = true;
      const pendingText = `已等待 ${seconds} 秒（由 Workflow 计时）。继续下一步，并自行确认效果。`;
      const pendingTool = [...timeline].reverse().find((x) => x.type === 'tool' && x.id === (call && call.id));
      if (pendingTool) { pendingTool.status = 'done'; pendingTool.result = pendingText; }
      const state = {
        v: 1, runId, sessionId, model, searchEnabled, agentMode,
        messages: stripStateImages(convo),
        acc, rAcc, tCalls, timeline,
      };
      await saveRunState(env, runId, sessionId, state);

      let instance = null;
      try {
        if (!env.WAIT_WORKFLOW) throw new Error('WAIT_WORKFLOW binding missing');
        instance = await env.WAIT_WORKFLOW.create({ params: { runId, seconds } });
      } catch (e) {
        console.log(`[durable-wait] create failed, fallback local: ${String((e && e.name) || 'Error')}`);
      }
      emit({ durableWait: { seconds, runId, workflowId: instance && instance.id } });

      // 本连接还活着时，本地等到点后尝试接管；抢不到说明 Workflow 回调已经接管。
      await new Promise((resolve, reject) => {
        if (signal.aborted) return reject(abortError());
        const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, Math.max(0, seconds) * 1000);
        const onAbort = () => { clearTimeout(timer); signal.removeEventListener('abort', onAbort); reject(abortError()); };
        signal.addEventListener('abort', onAbort, { once: true });
      });

      const leaseOwner2 = await claimRun(env, runId);
      if (!leaseOwner2) throw new RunSuperseded();
      emit({ durableWaitDone: { runId } });
    };

    const cleanHistory = normalized.filter(m => m.role !== 'system');

    let sysMsg = '你是 YAONET 的 AI 助手。';
    if (agentMode) {
      sysMsg = AGENT_SYSTEM_PROMPT;
    }
    const chatTools = resolveActiveTools(agentMode, searchEnabled);
    sysMsg += '\n\n' + buildToolCatalog(chatTools);
    const messages = [{ role: 'system', content: sysMsg }, ...trimHistoryImages(cleanHistory)];

    try {
      await runAgent(messages, env, ctx, emit, signal, model, searchEnabled, agentMode,
        (d) => { acc += d; textSinceTool += d; },
        (r) => {
          rAcc += r;
          if (!curThink) { curThink = { type: 'reasoning', text: '' }; timeline.push(curThink); }
          curThink.text += r;
        },
        (t) => {
          // 工具前的正文先落成 text 段，界面才能把新时间线框排在正文下面
          if (textSinceTool.trim()) timeline.push({ type: 'text', text: textSinceTool });
          textSinceTool = '';
          tCalls.push(t); curThink = null; timeline.push({ type: 'tool', ...t });
        },
        (td) => {
          const b = [...timeline].reverse().find((x) => x.type === 'tool' && x.id === td.id);
          if (b) {
            const r = String(td.result || '');
            b.status = td.status;
            b.result = r.length > 2000 ? r.slice(0, 2000) + '…（已截断，原文只保留在当轮）' : r;
          }
        },
        onDurableWait,
        { uid: auth && auth.uid ? String(auth.uid) : '' }
      );
      success = true;
    } catch (e) {
      if (isRunSuperseded(e)) {
        // Workflow 回调已经接管这次运行，本连接直接退出，避免两边同时写库。
        console.log(`[durable-wait] superseded run=${logTag(runId)}`);
      } else {
        let msg = isAbortError(e) ? (runCtl.signal.aborted ? '请求已取消' : '处理中断') : ((e && e.message) || '处理失败');
        emit({ error: msg });
        try {
          await insertAssistantMessage(env, sessionId, '（AI 没有返回内容：' + String(msg).slice(0, 180) + '）', '', '[]', agentMode, runId);
        } catch (e) {
          console.log('[insert] chat-error-note failed err=' + String((e && e.name) || 'Error'));
        }
        await finishRun(env, runId, runCtl.signal.aborted ? 'canceled' : 'error');
      }
    }

    try {
      if (success && (acc.trim() || rAcc.trim() || tCalls.length > 0)) {
        try {
          await insertAssistantMessage(env, sessionId, acc || '', rAcc || '', JSON.stringify({ v: 2, tools: tCalls, timeline }), agentMode, runId);
        } catch (e) {
          console.log('[insert] chat failed err=' + String((e && e.name) || 'Error'));
        }
      }
      if (success && durableUsed) await finishRun(env, runId, 'done');
      finishLog({ stage: success ? (durableUsed ? 'done' : 'stream-done') : 'stream-error', src: 'chat',
        run: logTag(runId), sid: logTag(sessionId), tools: tCalls.length,
        acc: String(acc || '').length, think: String(rAcc || '').length,
        ok: !!success, aborted: runCtl.signal.aborted });
      await writeChain;
      emit({ done: true });
      await writeChain;
    } finally {
      clearInterval(heartbeat);
      closed = true;
      writer.close().catch(() => {});
      if (activeRuns.get(sessionId) === runCtl) activeRuns.delete(sessionId);
    }
  })();

  // 即使前端断开，也把这个任务挂到 waitUntil，尽量让它继续跑完并落库
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(runTask);

  return new Response(readable, { headers: { ...sseHeaders(), 'X-Accel-Buffering': 'no', 'Cache-Control': 'no-cache, no-transform' } });
}

/* ==================== Agent 执行逻辑 ==================== */

/* 工具调用前置校验：不存在的工具、坏 JSON、缺必填参数都变成一条可读的 tool error，
   交给模型下一轮自我修正；不要让 Workflow 因 throw 直接静默失败。 */
function parseToolArguments(rawArgs) {
  if (rawArgs == null || String(rawArgs).trim() === '') return { args: {}, error: '' };
  try {
    const parsed = JSON.parse(String(rawArgs));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { args: {}, error: '参数必须是一个 JSON 对象' };
    return { args: parsed, error: '' };
  } catch (e) {
    return { args: {}, error: `参数不是合法 JSON：${(e && e.message) || String(e)}` };
  }
}

function normalizeToolCall(activeTools, rawName, rawArgs) {
  const list = Array.isArray(activeTools) ? activeTools : [];
  const wanted = String(rawName || '').trim();
  const def = list.find((t) => t && t.function && (
    t.function.name === wanted || String(t.function.name || '').toLowerCase() === wanted.toLowerCase()
  ));
  const parsed = parseToolArguments(rawArgs);
  const name = def ? def.function.name : wanted;
  if (!def) {
    const available = list.map((t) => t && t.function && t.function.name).filter(Boolean).join('、') || '（当前没有可用工具）';
    return { name, args: parsed.args, error: `未知工具 "${wanted || '(空名称)'}"。当前可用工具：${available}。请改用可用工具，或直接给出最终回答；不要重复调用不存在的工具。` };
  }
  if (parsed.error) return { name, args: parsed.args, error: `工具 ${name} 参数错误：${parsed.error}。请修正参数后重试。` };
  const required = (def.function.parameters && def.function.parameters.required) || [];
  const missing = required.filter((k) => parsed.args[k] === undefined || parsed.args[k] === null);
  if (missing.length) return { name, args: parsed.args, error: `工具 ${name} 缺少必填参数：${missing.join('、')}。请补齐后重试。` };
  return { name, args: parsed.args, error: '' };
}

let visionOk = true; // 上游是否接受图片输入（被拒一次后置 false）
async function runAgent(messages, env, ctx, emit, signal, model, searchEnabled, agentMode, onText, onReasoning, onTool, onToolDone, onDurableWait, opts = {}) {
  const convo = messages.slice();
  const uid = String(opts.uid || '');
  // 用户自带模型 key 时，整个 agent 循环都打到他自己的上游
  let genv = env;
  let box = null;
  if (uid) {
    try {
      const me = await env.DB.prepare('SELECT ai_key, ai_base, ai_model, ai_proto, ib_key, ib_machine FROM users WHERE id = ?').bind(uid).first();
      if (me && me.ai_key) {
        const k = await decryptSecret(env, me.ai_key);
        if (k) genv = { ...env, AI_API_KEY: k, AI_BASE_URL: me.ai_base || env.AI_BASE_URL, AI_MODEL: me.ai_model || env.AI_MODEL, AI_PROTO: (String(me.ai_proto || '').trim() ? normalizeProto(me.ai_proto) : await platformProto(env)) };
      }
      if (me && me.ib_key) {
        const bk = await decryptSecret(env, me.ib_key);
        if (bk) box = { key: bk, machine: me.ib_machine || '' };
      }
    } catch (e) {}
  }

  let activeTools = resolveActiveTools(agentMode, searchEnabled);
  if (activeTools.length === 0) activeTools = null;

  let toolExecCount = 0;      // 本次 invocation 已真正执行（含网络请求）的工具次数
  let budgetExhausted = false; // 撞到 subrequest 上限后置位：后续一律不发网络请求

  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (signal.aborted) throw abortError(signal);
    const isLast = round === MAX_ROUNDS - 1;

    if (isLast) {
      convo.push({ role: 'system', content: '这是最后一步。请直接给出最终答案，不要再调用工具。' });
    }

    emit({ status: round === 0 ? 'thinking' : 'continuing' });

    const callOpts = {
      tools: isLast ? null : activeTools,
      onDelta: (d) => { emit({ delta: d }); if (onText) onText(d); },
      onReasoning: (r) => { emit({ reasoning: r }); if (onReasoning) onReasoning(r); },
      signal, model,
      temperature: agentMode ? AGENT_TEMPERATURE : undefined,
    };
    pruneOldImages(convo, round - 1); // 只保留上一轮工具产生的截图

    let completion;
    try {
      completion = await callModel(agentMode ? withAgentRuntimeGuard(convo) : convo, genv, callOpts);
    } catch (e) {
      // 上游若不接受图片输入，摘掉图片消息重试一次，并记住不要再发
      const hasImg = convo.some((m) => m && m._img);
      console.log('[vision] completion failed err=' + String((e && e.name) || 'Error') + ' hasImg=' + hasImg);
      if (hasImg) {
        visionOk = false;
        for (let i = convo.length - 1; i >= 0; i--) if (convo[i] && convo[i]._img) convo.splice(i, 1);
        completion = await callModel(agentMode ? withAgentRuntimeGuard(convo) : convo, genv, callOpts);
      } else {
        throw e;
      }
    }
    const { content, toolCalls, finishReason } = completion;
    // 记账：按字符估算（上游流式不返回 usage）。自带 key 的也记，只是不拦截。
    if (uid) chargeUserTokens(env, uid, estimateTokens(content) + 200);
    console.log(`[agent] round=${round} finish=${finishReason} tools=${toolCalls.length} text_len=${String(content || '').length} think_len=${String((completion && completion.reasoning) || '').length}`);

    if (!toolCalls.length) {
      if (finishReason === 'length') emit({ delta: '\n\n_（这一轮输出撞到长度上限，正文没生成完整；点重新生成可以再来一次。）_' });
      return;
    }

    convo.push({ role: 'assistant', content: content || null, tool_calls: toolCalls });

    for (const call of toolCalls) {
      if (signal.aborted) throw abortError(signal);
      const parsed = normalizeToolCall(activeTools, call.function && call.function.name, call.function && call.function.arguments);
      const name = parsed.name;
      const args = parsed.args;

      emit({ tool: name, args, callId: call.id });
      if (onTool) onTool({ name, args, id: call.id });

      // 预算闸门：撞过上限就彻底停手；接近上限就不许再拆步，逼模型合并成批量命令
      if (budgetExhausted || toolExecCount >= MAX_TOOL_EXECS_PER_RUN) {
        budgetExhausted = true;
        const why = '工具未执行。不要再调用任何工具，也不要重试；立即用已有的工具结果写出汇报：已完成什么、卡在哪、下一步一条命令怎么写。';
        convo.push({ role: 'tool', tool_call_id: call.id, content: why });
        emit({ toolDone: name, callId: call.id, result: '（未执行）', status: 'error' });
        if (onToolDone) onToolDone({ id: call.id, name, result: '（未执行）', status: 'error' });
        continue;
      }

      let result = '';
      let status = 'done';

      if (parsed.error) {
        result = `工具调用失败：${parsed.error}`;
        status = 'error';
      } else {
        // 长“干等待”交给 Workflow：把等待点之前的完整对话和展示状态落库，
        // 由 WaitWorkflow 计时，到点回调 /api/agent/resume 从下一条 LLM 回合继续。
        const waitSec = name === 'wait' ? Number(args.seconds != null ? args.seconds : args.sec) : 0;
        if (name === 'wait' && waitSec >= DURABLE_WAIT_MIN_SECONDS && onDurableWait) {
          const text = `已等待 ${waitSec} 秒（由 Workflow 计时）。继续下一步，并自行确认效果。`;
          convo.push({ role: 'tool', tool_call_id: call.id, content: text });
          await onDurableWait(waitSec, convo, call);
          emit({ toolDone: name, callId: call.id, result: text, status: 'done' });
          if (onToolDone) onToolDone({ id: call.id, name, result: text, status: 'done' });
          continue;
        }

        try {
          toolExecCount++;
          if (name === 'web_search') {
            result = await searchDuckDuckGo(args.query, env);
          } else if (agentMode) {
            result = await executeInstaBoxTool(env, name, args, signal, box);
          } else {
            result = '未知工具';
          }
          if (typeof result !== 'string') {
            try { result = JSON.stringify(result); } catch (e) { result = String(result); }
          }
        } catch (e) {
          if (isAbortError(e) && signal.aborted) throw e;
          const raw = (e && e.message) || String(e);
          if (/subrequests?|too many (sub)?requests|quota|rate limit/i.test(raw)) {
            budgetExhausted = true;
            result = `工具执行失败（本次运行额度已到）：${clipToolError(raw, 300)}\n不要再调用任何工具；把剩余动作合并成 1 条批量 shell 命令写进汇报，或直接说明已完成到哪一步。`;
          } else {
            result = `工具执行失败：${clipToolError(raw)}${toolErrorHint(raw)}`;
          }
          status = 'error';
        }
      }

      // 截图类结果：像素只走「上行喂模型 + 下行给客户端看一次」两条一次性通道。
      // 不塞进 toolDone 文本，不进 convo 长期历史，更不落库——用完即弃。
      const { text: resultText, images: shots } = splitInlineImages(result);
      const shot = shots[0] || null;
      if (shot) {
        if (visionOk) {
          convo.push({ role: 'tool', tool_call_id: call.id, content: resultText + '\n（截图已附在下一条消息）' });
          shots.forEach((s, i) => {
            const slot = shots.length > 1
              ? (i === 0 ? '第 1/2 张：无标注纯图 —— 界面真实样子以它为准（标注会挡字、挡按钮）。' : '第 2/2 张：带编号/网格/洋红十字的标注图 —— 只用它取 click{id:N} 的编号和模型视图坐标。')
              : '上一条工具返回的屏幕截图，请据此判断当前界面。';
            convo.push({
              role: 'user',
              content: [
                { type: 'text', text: `（系统自动附加）${slot}` },
                { type: 'image_url', image_url: { url: `data:${s.mime};base64,${s.data}` } },
              ],
              _img: true,
              _imgRound: round,
            });
          });
        } else {
          convo.push({ role: 'tool', tool_call_id: call.id, content: resultText });
        }
        // 客户端拿 base64 只是传输：前端立刻转成 Blob 显示，服务端不留副本
        emit({
          image: {
            mime: shot.mime,
            data: shot.data,
            bytes: shot.bytes,
            name,
            width: shot.width,
            height: shot.height,
          },
        });
      } else {
        convo.push({ role: 'tool', tool_call_id: call.id, content: result });
      }
      emit({ toolDone: name, ...(name === 'computer' ? { action: String(args.action || '') } : {}), callId: call.id, result: resultText, status });
      if (onToolDone) onToolDone({ id: call.id, name, action: name === 'computer' ? String(args.action || '') : '', result: resultText, status });
    }

    // 预算用尽：给模型一次「不带工具」的收尾机会（不消耗工具请求）；连 AI 请求也失败时兜底文案
    if (budgetExhausted) {
      try {
        convo.push({ role: 'system', content: '工具预算已用尽，禁止再调用任何工具。直接输出汇报：已完成什么（附路径/命令/界面证据）、卡在哪一步、用户下一步该怎么做。' });
        await callModel(agentMode ? withAgentRuntimeGuard(convo) : convo, genv, {
          tools: null,
          onDelta: (d) => { emit({ delta: d }); if (onText) onText(d); },
          onReasoning: (r) => { emit({ reasoning: r }); if (onReasoning) onReasoning(r); },
          signal, model,
          temperature: agentMode ? AGENT_TEMPERATURE : undefined,
        });
      } catch (e) {
        if (isAbortError(e) && signal.aborted) throw e;
        emit({ delta: '\n\n_（先停在这里，云端机器状态已保留，回复「继续」可以从当前进度接着做。）_' });
      }
      return;
    }
  }
}

/* ==================== 屏幕捕获（容器内 scrot + files/content 取回） ==================== */
// InstaBox 没有截图 REST 路由（/desktop/screenshot 是 404），桌面只对外暴露 VNC(RFB) 流。
// 所以像素只能从容器内部拿：scrot 抓图 → GET /files/content 读二进制。
let shotSeq = 0;
function nextShotPath() { shotSeq += 1; return `/tmp/.yao-shot-${Date.now()}-${shotSeq}.png`; }

function screenDisplayPreamble() {
  return [
    'D=$(ls /tmp/.X11-unix 2>/dev/null | sed -n "s/^X//p" | head -1)',
    'if [ -z "$D" ]; then echo NO_DISPLAY >&2; exit 3; fi',
    'export DISPLAY=":$D"',
  ].join('; ');
}

async function execOnBox(baseUrl, machineId, headers, cmd, signal) {
  const res = await fetch(`${baseUrl}/machines/${machineId}/exec`, {
    method: 'POST', headers, body: JSON.stringify({ cmd }), signal,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) {}
  if (!res.ok) throw new Error(`exec HTTP ${res.status}: ${clipToolError(text, 400)}`);
  return data || { stdout: text, exitCode: 0 };
}

const SCREEN_VIEW_WIDTH = 1280;
const GRID_PX = 128; // 截图网格间距（模型视图像素）
// 最近一次截图：记录模型视图到整屏的映射，供 click/zoom 使用
let lastSom = { ts: 0, items: [], screenW: 0, screenH: 0, viewW: 0, viewH: 0, scale: 1 };
// 点击轨迹：用于打断“同一坐标反复点”的死循环
let clickTrace = [];

async function captureScreen(baseUrl, machineId, apiKey, headers, signal, opts = {}) {
  const annotate = opts.annotate !== false;           // 默认开 SoM 标注（编号框）
  const grid = opts.grid === 0 ? 0 : (opts.grid || 128); // 默认画 128px 坐标网格
  const mark = opts.mark ? ` --mark ${opts.mark}` : '';
  const shotPath = nextShotPath();
  const outPath = shotPath.replace('.png', '-view.png');   // 标注图（编号 + 网格 + 十字）
  const cleanPath = shotPath.replace('.png', '-clean.png'); // 纯图（无任何标注）
  const jsonPath = shotPath.replace('.png', '-see.json');
  const cmd = [
    screenDisplayPreamble(),
    'rm -f /tmp/.yao-shot-*.png /tmp/.yao-shot-*.json 2>/dev/null',
    `scrot -o ${shotPath} >/dev/null 2>&1 || { echo SCROT_FAILED >&2; exit 4; }`,
    `python3 /data/home/agent-tools/see.py --image ${shotPath} --out ${outPath} --width ${SCREEN_VIEW_WIDTH} --annotate ${annotate ? 1 : 0} --grid ${grid}${mark} > ${jsonPath} 2>/tmp/.yao-see-err.txt || { echo SEE_FAILED >&2; cat /tmp/.yao-see-err.txt >&2; exit 5; }`,
    // 纯图：同尺寸缩放，不画任何框/网格/十字；失败就退回标注图当纯图
    `python3 /data/home/agent-tools/see.py --image ${shotPath} --out ${cleanPath} --width ${SCREEN_VIEW_WIDTH} --annotate 0 --grid 0 >/dev/null 2>&1 || cp ${outPath} ${cleanPath} 2>/dev/null`,
    // 前台窗口：type 之前必须核对的那一行
    `echo "ACTIVE_WINDOW=$(xdotool getactivewindow getwindowname 2>/dev/null | head -1 | tr -d '\\n')"`,
    `cat ${jsonPath}`,
  ].join('; ');

  let shot = await execOnBox(baseUrl, machineId, headers, cmd, signal);
  if (shot.exitCode === 3) {
    try {
      await fetch(`${baseUrl}/machines/${machineId}/desktop`, {
        method: 'POST', headers, body: JSON.stringify({ action: 'start' }), signal,
      });
    } catch (e) { if (isAbortError(e)) throw e; }
    await new Promise((done) => setTimeout(done, 4000));
    shot = await execOnBox(baseUrl, machineId, headers, cmd, signal);
  }
  if (shot.exitCode !== 0 && shot.exitCode !== undefined) {
    const hint = shot.exitCode === 4
      ? '容器内 scrot 不可用：这个模板没装桌面工具，先调 POST /v1/machines/{id}/desktop {action:"install"}（约 30 秒）。'
      : (shot.exitCode === 5 ? '元素扫描脚本执行失败（见 stderr）。' : '');
    throw new Error(`截屏失败（exit ${shot.exitCode}）：${String(shot.stderr || '').slice(0, 160)} ${hint}`.trim());
  }

  const jsonLine = String(shot.stdout || '').trim().split('\n').filter((l) => l.trim().startsWith('{')).pop();
  let meta = null;
  try { meta = JSON.parse(jsonLine); } catch (e) {}
  if (!meta || !meta.view || !meta.view.w) throw new Error('截图元数据解析失败，请重试');
  const activeMatch = String(shot.stdout || '').match(/^ACTIVE_WINDOW=(.*)$/m);
  const activeWindow = activeMatch ? activeMatch[1].trim().slice(0, 80) : '';

  const readBoxImage = async (path, mime) => {
    const r = await fetch(
      `${baseUrl}/machines/${machineId}/files/content?path=${encodeURIComponent(path)}`,
      { headers: { 'Authorization': `Bearer ${apiKey}` }, signal },
    );
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      throw new Error(`截图文件读取失败 (HTTP ${r.status})：${t.slice(0, 160)}`);
    }
    const b = await r.arrayBuffer();
    if (b.byteLength < 1024) throw new Error('截图文件异常（体积过小）');
    if (b.byteLength > 6 * 1024 * 1024) throw new Error('截图文件过大（>6MB），请降低桌面分辨率');
    const u8 = new Uint8Array(b);
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    }
    return { dataUrl: `data:${mime || 'image/png'};base64,${btoa(bin)}`, bytes: b.byteLength };
  };

  const buf = await fetch(
    `${baseUrl}/machines/${machineId}/files/content?path=${encodeURIComponent(outPath)}`,
    { headers: { 'Authorization': `Bearer ${apiKey}` }, signal },
  ).then((r) => {
    if (!r.ok) throw new Error(`截图文件读取失败 (HTTP ${r.status})`);
    return r.arrayBuffer();
  });
  if (buf.byteLength < 1024) throw new Error('截图文件异常（体积过小）');
  if (buf.byteLength > 6 * 1024 * 1024) throw new Error('截图文件过大（>6MB），请降低桌面分辨率');

  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  let clean = null;
  try { clean = await readBoxImage(cleanPath); } catch (e) { if (isAbortError(e)) throw e; }
  const result = {
    dataUrl: `data:image/png;base64,${btoa(binary)}`,
    bytes: buf.byteLength,
    cleanDataUrl: clean ? clean.dataUrl : '',
    cleanBytes: clean ? clean.bytes : 0,
    activeWindow,
    screenW: meta.screen.w, screenH: meta.screen.h,
    viewW: meta.view.w, viewH: meta.view.h,
    scale: meta.scale,
    items: Array.isArray(meta.items) ? meta.items : [],
    annotated: annotate,
  };
  lastSom = {
    ts: Date.now(), items: result.items,
    screenW: result.screenW, screenH: result.screenH,
    viewW: result.viewW, viewH: result.viewH, scale: result.scale,
  };
  return result;
}

function shotText(shot) {
  const kb = Math.round(shot.bytes / 1024);
  const mark = shot.annotated ? `，已标注 ${shot.items.length} 个可交互元素` : '';
  const head = `[当前屏幕截图] 屏幕 ${shot.screenW}x${shot.screenH}，模型视图 ${shot.viewW}x${shot.viewH}（坐标 x∈[0,${shot.viewW}]、y∈[0,${shot.viewH}]，图上每 ${GRID_PX} 像素一条网格线）${mark}，${kb} KB`;
  const focus = shot.activeWindow
    ? `\n前台窗口：「${shot.activeWindow}」← type 之前必须核对这一行，打错窗口就是盲打`
    : '\n前台窗口：（未取到，type 前先点目标窗口抢焦点）';
  const list = (shot.annotated && Array.isArray(shot.items) && shot.items.length)
    ? '\n编号元素（优先用 computer{action:"click", id:N} 精确点击，比报像素准）：\n' +
      shot.items.slice(0, 24).map((e) => `#${e.id} ${e.role}${e.name ? '「' + String(e.name).slice(0, 24) + '」' : ''} @(${e.vx},${e.vy})`).join('\n')
    : '\n（本次没扫到可点元素编号，只能用 x/y 像素或先 zoom 再点）';
  return head + focus + list;
}

function shotWithImage(shot, prefix) {
  const head = `${prefix ? prefix + '\n' : ''}${shotText(shot)}\n两张图：第一张 screen-clean 是无标注纯图（以它为准判断界面真实样子），第二张 screen-annotated 带编号/网格/十字（只用它取编号和坐标）。`;
  const parts = [];
  if (shot.cleanDataUrl) parts.push(`![screen-clean ${shot.viewW}x${shot.viewH}](${shot.cleanDataUrl})`);
  parts.push(`![screen-annotated ${shot.viewW}x${shot.viewH}](${shot.dataUrl})`);
  return `${head}\n\n${parts.join('\n')}`;
}

/* ==================== InstaBox 对接 ==================== */
async function executeInstaBoxTool(env, name, args, signal, box) {
  // 只认用户自己的 key/机器，环境变量这条路已经彻底断开
  const apiKey = String((box && box.key) || '').trim();
  if (!apiKey) throw new Error('还没有配置你自己的 InstaBox，去「账户」里填 Key 和机器 ID');
  const headers = { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' };
  const baseUrl = 'https://api.instabox.sh/v1';

  let machineId = String((box && box.machine) || '').trim();
  if (!machineId) {
    try {
      const listRes = await fetch(`${baseUrl}/machines`, { headers, signal });
      if (listRes.ok) {
        const listData = await listRes.json();
        const machines = listData.data || listData.machines || listData;
        if (Array.isArray(machines) && machines.length > 0) {
          machineId = machines[0].id || machines[0].machine_id;
        }
      }
    } catch (e) {
      if (isAbortError(e)) throw e;
      throw new Error(`获取机器列表失败：${e.message}`);
    }
  }
  if (!machineId) throw new Error('没找到可用机器：去「账户」里填一下机器 ID');

  // 续租：与「提问即续租」共用同一套逻辑（5 分钟节流）；机器在冷却期时给出可读提示
  try {
    const lease = await ensureInstaboxLease(env, 'tool', box);
    if (lease && lease.ok === false && /cooldown/i.test(String(lease.body || lease.reason || ''))) {
      throw new Error('InstaBox 机器刚被挂起，正在 10 分钟冷却期，暂时无法执行工具；稍后会自动恢复。');
    }
  } catch (e) {
    if (e && /冷却期/.test(String(e.message || ''))) throw e;
    /* 其余续租失败不阻塞工具执行 */
  }

  // ---------- shell ----------
  if (name === 'shell') {
    const cmdValue = args.command || args.cmd || '';
    if (!cmdValue) throw new Error('shell 命令为空');

    // 用 timeout 在容器内硬杀，避免前端断开后命令继续跑
    const cmdBytes = new TextEncoder().encode(cmdValue);
    let cmdBin = '';
    for (let i = 0; i < cmdBytes.length; i += 0x8000) cmdBin += String.fromCharCode.apply(null, cmdBytes.subarray(i, i + 0x8000));
    const cmdB64 = btoa(cmdBin);
    const cmdId = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const scriptPath = `/tmp/.yao-cmd-${cmdId}.sh`;
    const wrapped = `printf '%s' '${cmdB64}' | base64 -d > ${scriptPath}; bash -lc "$(cat ${scriptPath})"; __yao_ec=$?; rm -f ${scriptPath}; exit $__yao_ec`;

    let res;
    try {
      res = await fetch(`${baseUrl}/machines/${machineId}/exec`, {
        method: 'POST',
        // InstaBox 平台允许的最长单条命令是 10 分钟（timeoutSeconds max 600）；
        // 更长的任务必须 nohup 放后台再轮询日志。
        headers: { ...headers, 'X-Instabox-Exec-Keepalive': '1' },
        body: JSON.stringify({ cmd: wrapped, timeoutSeconds: 600 }),
        signal,
      });
    } catch (e) {
      if (isAbortError(e)) throw e;
      throw new Error(`网络请求失败（exec）：${e.message}`);
    }

    const rawText = await res.text();
    let data;
    try { data = JSON.parse(rawText); } catch (e) {
      if (!res.ok) throw new Error(`Exec 失败 (HTTP ${res.status}): ${rawText.slice(0, 300)}`);
      return rawText;
    }

    if (!res.ok) {
      const errMsg = (data.error && data.error.message) || data.message || rawText.slice(0, 300);
      throw new Error(`Exec 失败 (HTTP ${res.status}): ${errMsg}`);
    }

    if (data.exitCode !== 0 && data.exitCode !== undefined) {
      const parts = [`[exit_code: ${data.exitCode}]`];
      if (data.timedOut) parts.push('(命令被平台判定超时并终止)');
      if (data.stderr) parts.push(`[stderr]\n${data.stderr}`);
      if (data.stdout) parts.push(`[stdout]\n${data.stdout}`);
      return parts.join('\n');
    }

    return data.stdout || data.stderr || '(命令执行成功，无输出)';
  }

  // ---------- wait：纯等待，不碰桌面 ----------
  if (name === 'wait') {
    const raw = Number(args.seconds != null ? args.seconds : args.sec);
    const sec = Number.isFinite(raw) && raw > 0 ? raw : 1;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, sec * 1000);
      const onAbort = () => { clearTimeout(timer); reject(abortError()); };
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
    });
    return `已等待 ${sec} 秒。继续下一步，并自行确认效果。`;
  }

  // ---------- take_screenshot ----------
  if (name === 'take_screenshot') {
    const shot = await captureScreen(baseUrl, machineId, apiKey, headers, signal);
    return shotWithImage(shot, null);
  }

  // ---------- computer：桌面操作（xdotool） ----------
  if (name === 'computer') {
    const action = String(args.action || 'screenshot').toLowerCase();
    const num = (v, d) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : d);
    const pre = screenDisplayPreamble();

    const ensureView = async () => {
      if (!lastSom.viewW || !lastSom.screenW) {
        await captureScreen(baseUrl, machineId, apiKey, headers, signal);
      }
      return lastSom;
    };

    // 死循环闸门：同一个点（10px 网格）最近点过 3 次就直接拒绝，逼模型换策略
    if (action === 'click' || action === 'double_click') {
      const key = args.id != null
        ? `id:${Number(args.id)}`
        : `xy:${Math.round((Number(args.x) || 0) / 10)}:${Math.round((Number(args.y) || 0) / 10)}`;
      const now = Date.now();
      clickTrace = clickTrace.filter((c) => now - c.ts < 180000);
      const hits = clickTrace.filter((c) => c.key === key).length;
      if (hits >= 2) {
        return `拒绝执行：坐标 ${args.id != null ? '#id=' + args.id : `(${args.x},${args.y})`} 最近已经点过 ${hits} 次，界面没有按预期变化，再点大概率还是无效。\n` +
          `必须换策略，三选一：\n` +
          `1) 地址栏 / 搜索框 → 不要用鼠标点，直接 computer{action:"key", keys:"ctrl+l"} 再 type；\n` +
          `2) 网页里的按钮 / 链接 → computer{action:"domclick", text:"按钮上的文字"}，让浏览器自己算元素中心；\n` +
          `3) 看不清目标 → 先 computer{action:"zoom"} 放大，或用 see 确认当前到底是哪个窗口在前台。`;
      }
      clickTrace.push({ key, ts: now });
      if (clickTrace.length > 40) clickTrace = clickTrace.slice(-20);
    }

    if (action === 'screenshot' || action === 'see') {
      // 永远现截，绝不复用旧图：给模型看的必须是此刻的屏幕
      const shot = await captureScreen(baseUrl, machineId, apiKey, headers, signal);
      return shotWithImage(shot, action === 'see' ? '已获取当前桌面原图。' : null);
    }



    if (action === 'zoom') {
      const view = await ensureView();
      const vx = (v) => Math.round(Number(v) * view.screenW / view.viewW);
      const vy = (v) => Math.round(Number(v) * view.screenH / view.viewH);
      const x = vx(num(args.x, 0)), y = vy(num(args.y, 0));
      const w = Math.min(view.screenW, Math.max(80, Math.round(num(args.w, 800) * view.screenW / view.viewW)));
      const h = Math.min(view.screenH, Math.max(60, Math.round(num(args.h, 500) * view.screenH / view.viewH)));
      const factor = Math.min(4, Math.max(1, Number(args.factor) || 2));
      const cropPath = nextShotPath().replace('.png', '-crop.png');
      const zoomPath = cropPath.replace('-crop.png', '-zoom.png');
      const py = `python3 -c "from PIL import Image; im=Image.open('${cropPath}'); im.resize((int(im.width*${factor}), int(im.height*${factor})), Image.LANCZOS).save('${zoomPath}')"`;
      const cmd = [
        screenDisplayPreamble(),
        'rm -f /tmp/.yao-shot-*.png 2>/dev/null',
        `scrot -a ${x},${y},${w},${h} -o ${cropPath} >/dev/null 2>&1 || { echo CROP_FAILED >&2; exit 5; }`,
        `${py} 2>/dev/null || cp ${cropPath} ${zoomPath}`,
        `python3 -c "from PIL import Image;im=Image.open('${zoomPath}');print(im.width,im.height)" 2>/dev/null || echo 0 0`,
      ].join('; ');
      const out = await execOnBox(baseUrl, machineId, headers, cmd, signal);
      if (out.exitCode !== 0 && out.exitCode !== undefined) {
        throw new Error(`区域截图失败（exit ${out.exitCode}）：区域 (${x},${y}) ${w}x${h} 可能超出屏幕。${String(out.stderr || '').slice(0, 120)}`);
      }
      const sizes = String(out.stdout || '').trim().split('\n');
      const outSize = (sizes[0] || '0 0').trim();
      const fileRes = await fetch(
        `${baseUrl}/machines/${machineId}/files/content?path=${encodeURIComponent(zoomPath)}`,
        { headers: { 'Authorization': `Bearer ${apiKey}` }, signal },
      );
      if (!fileRes.ok) throw new Error(`放大截图读取失败 (HTTP ${fileRes.status})`);
      const buf = await fileRes.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      const outDims = outSize.split(/\s+/).filter(Boolean).join('×');
      return `[区域放大 ${factor}x] 从模型视图 (${num(args.x, 0)}, ${num(args.y, 0)}) 取的 ${num(args.w, 800)}×${num(args.h, 500)}，对应整屏 (${x}, ${y}) ${w}×${h}，输出 ${outDims || '未知'} 像素（${Math.round(buf.byteLength / 1024)} KB）。\n点击/拖拽坐标仍按模型视图 ${view.viewW}×${view.viewH} 算，不要用这张放大图的坐标。\n\n![zoom](data:image/png;base64,${btoa(binary)})`;
    }

    if (action === 'wait') {
      const sec = Math.min(10, Math.max(0.2, Number(args.seconds) || 1));
      await new Promise((done) => setTimeout(done, sec * 1000));
      const shot = await captureScreen(baseUrl, machineId, apiKey, headers, signal);
      return shotWithImage(shot, `已等待 ${sec} 秒。`);
    }

    // ---------- 网页内按 DOM 精确点击（CDP）----------
    // 比像素靠谱得多：元素矩形由浏览器自己算，点的是元素中心，不受缩放影响。
    if (action === 'domclick' || action === 'domfind' || action === 'domlist') {
      const shq = (v) => "'" + String(v).replace(/'/g, "'\\''") + "'";
      const parts = ['python3 /data/home/agent-tools/webclick.py'];
      if (action === 'domlist') parts.push('--list');
      if (args.selector) parts.push(`--selector ${shq(args.selector)}`);
      else if (args.text) parts.push(`--text ${shq(args.text)}`);
      else if (action !== 'domlist') return 'domclick/domfind 需要 text（元素文字）或 selector（CSS 选择器）。';
      if (args.index !== undefined && args.index !== null) parts.push(`--index ${Math.max(0, Number(args.index) || 0)}`);
      if (action === 'domfind') parts.push('--dry');
      const out = await execOnBox(baseUrl, machineId, headers, `${pre}; ${parts.join(' ')}`, signal);
      const parseInfo = (o) => {
        const line = String(o.stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop() || '';
        try { return JSON.parse(line); } catch (e) { return null; }
      };
      let info = parseInfo(out);
      // CDP 不可用有两种表现：脚本自己崩了（Connection refused，stdout 没有 JSON），
      // 或者脚本正常返回 no_page。两种都先拉起一次浏览器再重试，不能把 traceback 直接甩给模型。
      const errText = String(out.stderr || out.stdout || '');
      const cdpDown = !info && /Connection refused|URLError|Errno 111|ECONNREFUSED/i.test(errText);
      if (cdpDown || (info && !info.ok && String(info.error || '').indexOf('no_page') >= 0)) {
        await execOnBox(baseUrl, machineId, headers, `${pre}; bash /data/home/agent-tools/browser.sh`, signal);
        const out2 = await execOnBox(baseUrl, machineId, headers, `${pre}; ${parts.join(' ')}`, signal);
        info = parseInfo(out2) || info;
        if (!info) {
          throw new Error(`DOM 定位失败（浏览器调试端口起不来，exit ${out2.exitCode}）：${String(out2.stderr || out2.stdout || '').slice(-900)}`);
        }
      }
      if (!info) {
        throw new Error(`DOM 定位失败（exit ${out.exitCode}）：${String(out.stderr || out.stdout || '').slice(-1500)}`);
      }
      if (!info.ok) {
        const hint = info.error === 'not_found'
          ? '没找到匹配文字的元素：换更短的文字、改用 selector，或先 see 看当前是不是这个页面。'
          : (String(info.error || '').indexOf('no_page') >= 0
            ? 'Chromium 没开调试端口或没有打开的页面：先 computer{action:"see"} 确认浏览器有网页，再试。'
            : `错误：${info.error}`);
        return `DOM 定位失败：${hint}\n（当前页面 ${info.url || '未知'}）`;
      }
      if (action === 'domlist') {
        const items = (info.items || []).slice(0, 25).map((e, i) => `${i}. <${e.tag}> ${e.text || '(无文字)'} @(${e.x},${info.viewport ? info.viewport[0] : '?'}x${info.viewport ? info.viewport[1] : '?'})`).join('\n');
        return `当前页面可点元素（${info.url}）：\n${items}\n\n用 computer{action:"domclick", text:"<文字>"} 点击。`;
      }
      if (action === 'domfind') {
        return `已定位 <${info.tag}> 「${info.text}」 于视口 (${info.point[0]}, ${info.point[1]})，元素 ${info.size[0]}×${info.size[1]}，同文字元素共 ${info.count} 个（${info.url}）。要看效果就改用 domclick。`;
      }
      await new Promise((done) => setTimeout(done, 500));
      const shot = await captureScreen(baseUrl, machineId, apiKey, headers, signal);
      return shotWithImage(shot, `已按 DOM 精确点击 <${info.tag}> 「${info.text}」（基点 (${info.point[0]}, ${info.point[1]})，同文字 ${info.count} 个，取第 ${(args.index || 0)} 个）。`);
    }

    const view = await ensureView();
    const vx = (v) => Math.round(Number(v) * view.screenW / view.viewW);
    const vy = (v) => Math.round(Number(v) * view.screenH / view.viewH);

    let cmd = '';
    let done = '';
    let markPoint = null;
    // 编号优先：编号来自最近一次截图上的红色数字框（SoM 标注），直接取元素中心，
    // 比让模型报像素准得多——等价于 Claude 的 set-of-mark 用法。
    const pickById = (rawId) => {
      const id = Number(rawId);
      if (!Number.isFinite(id)) return null;
      return (lastSom.items || []).find((e) => Number(e.id) === id) || null;
    };

    if (action === 'click' || action === 'double_click' || action === 'right_click' || action === 'move') {
      let x, y, how;
      if (args.id !== undefined && args.id !== null && args.id !== '') {
        const it = pickById(args.id);
        if (!it) throw new Error(`编号 ${args.id} 不在最近一次截图的元素清单里（截图可能已过期或被应用改版）。先 computer{action:"see"} 重新取图，再用新编号。`);
        x = Math.round(it.x + it.w / 2);
        y = Math.round(it.y + it.h / 2);
        how = `编号 #${it.id} ${it.role}${it.name ? '「' + it.name + '」' : ''} 中心 → 屏幕 (${x}, ${y})`;
      } else {
        if (args.x === undefined || args.y === undefined) throw new Error('click/move 需要 id 或 x、y 坐标');
        x = vx(args.x); y = vy(args.y);
        how = `模型视图 (${num(args.x, 0)}, ${num(args.y, 0)}) → 屏幕 (${x}, ${y})`;
      }
      markPoint = `${x},${y}`;
      cmd = `xdotool mousemove --sync ${x} ${y}`;
      if (action === 'click') { cmd += '; xdotool click 1'; done = `左键单击 ${how}`; }
      if (action === 'double_click') { cmd += '; xdotool click --repeat 2 --delay 80 1'; done = `双击 ${how}`; }
      if (action === 'right_click') { cmd += '; xdotool click 3'; done = `右键单击 ${how}`; }
      if (action === 'move') { done = `鼠标移动到 ${how}`; }
    } else if (action === 'drag') {
      if ([args.x, args.y, args.to_x, args.to_y].some((v) => v === undefined)) throw new Error('drag 需要 x/y/to_x/to_y');
      const x1 = vx(args.x), y1 = vy(args.y), x2 = vx(args.to_x), y2 = vy(args.to_y);
      cmd = `xdotool mousemove --sync ${x1} ${y1} mousedown 1; xdotool mousemove --sync ${x2} ${y2} mouseup 1`;
      done = `拖拽 (${x1}, ${y1}) → (${x2}, ${y2})（整屏坐标）`;
      markPoint = `${x2},${y2}`;
    } else if (action === 'type') {
      const text = String(args.text == null ? '' : args.text);
      if (!text) throw new Error('type 需要 text');
      const bytes = new TextEncoder().encode(text);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      const b64 = btoa(bin);
      cmd = `printf '%s' '${b64}' | base64 -d > /tmp/.yao-type.txt; xdotool type --clearmodifiers --delay 20 --file /tmp/.yao-type.txt; rm -f /tmp/.yao-type.txt; echo "TYPED_INTO=$(xdotool getactivewindow getwindowname 2>/dev/null | head -1 | tr -d '\\n')"`;
      done = `已输入 ${text.length} 个字符`;
    } else if (action === 'key') {
      const keys = String(args.keys || '').trim();
      if (!/^[A-Za-z0-9+_\- ]{1,40}$/.test(keys)) throw new Error(`按键组合不合法：${keys.slice(0, 40)}（只允许字母数字和 + - _ 空格）`);
      cmd = `xdotool key --clearmodifiers ${keys}`;
      done = `按键 ${keys}`;
    } else if (action === 'scroll') {
      const dir = args.direction || 'down';
      const btn = { up: 4, down: 5, left: 6, right: 7 }[dir];
      if (!btn) throw new Error('scroll direction 只能是 up/down/left/right');
      const n = Math.min(30, Math.max(1, num(args.amount, 3)));
      if (args.x !== undefined && args.y !== undefined) cmd = `xdotool mousemove --sync ${vx(args.x)} ${vy(args.y)}; `;
      cmd += `xdotool click --repeat ${n} --delay 60 ${btn}`;
      done = `向${dir}滚动 ${n} 次`;
    } else {
      throw new Error(`未知 action：${action}`);
    }

    const out = await execOnBox(baseUrl, machineId, headers, `${pre}; ${cmd}`, signal);
    if (out.exitCode !== 0 && out.exitCode !== undefined) {
      throw new Error(`桌面操作失败（exit ${out.exitCode}）：${String(out.stderr || '').slice(0, 160)}`);
    }
    await new Promise((done) => setTimeout(done, 300));
    const shot = await captureScreen(baseUrl, machineId, apiKey, headers, signal, markPoint ? { mark: markPoint } : {});
    const typedInto = (String(out.stdout || '').match(/^TYPED_INTO=(.*)$/m) || [])[1];
    const typeNote = action === 'type'
      ? `（当前前台窗口：${(typedInto || '').trim() || '未知'}）—— 这不是你要输入的窗口就说明字打错地方了，切回焦点重打`
      : '';
    const note = markPoint ? '洋红十字标出的是本次点击落点，先看十字压在目标上再继续。' : '';
    return shotWithImage(shot, `${done}。${typeNote}${note}`);
  }

  // ---------- read_file ----------
  if (name === 'read_file') {
    let res;
    try {
      res = await fetch(`${baseUrl}/machines/${machineId}/files?path=${encodeURIComponent(args.path)}`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${apiKey}` },
        signal,
      });
    } catch (e) {
      if (isAbortError(e)) throw e;
      throw new Error(`网络请求失败（读取文件）：${e.message}`);
    }
    if (!res.ok) {
      const t = await res.text();
      throw new Error(t || `HTTP ${res.status}`);
    }
    return await res.text();
  }

  // ---------- write_file ----------
  if (name === 'write_file') {
    let res;
    try {
      res = await fetch(`${baseUrl}/machines/${machineId}/files`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: args.path, content: args.content }),
        signal,
      });
    } catch (e) {
      if (isAbortError(e)) throw e;
      throw new Error(`网络请求失败（写入文件）：${e.message}`);
    }
    if (!res.ok) {
      const t = await res.text();
      throw new Error(t || `HTTP ${res.status}`);
    }
    return '文件写入成功';
  }

  throw new Error('未知工具：' + name);
}

/* ==================== 搜索（Firecrawl keyless + 免费源兜底） ==================== */
const SEARCH_MAX = 6;
const SEARCH_SNIPPET = 160;
const SEARCH_BLOCKED = [
  'iconfont.cn', 'bing.com', 'sogou.com', 'baidu.com/link', 'apiclick.aspx',
  'b2b168.com', '11467.com', 'hc360.com', '51sole.com', 'gongchang.com',
];

function wsClean(v) {
  return String(v || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function wsClip(v, n) {
  const t = wsClean(v);
  return t.length <= n ? t : t.slice(0, n).replace(/[，,。.;；]$/, '') + '…';
}

function wsHost(u) {
  try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; }
}

const WS_STOP = new Set(['the', 'and', 'for', 'with', 'how', 'what', 'use', 'using', 'get', 'set', 'are', 'was', 'not', 'you', 'can', 'all', 'from', 'this', 'that', 'site']);

function wsTokens(query) {
  const q = String(query).replace(/site:[^\s]+/gi, ' ').toLowerCase();
  return (q.match(/[a-z][a-z0-9+#.-]{2,}/g) || []).filter((w) => !WS_STOP.has(w));
}

function wsPick(items, query, limit) {
  const seenUrl = new Set();
  const seenTitle = new Set();
  const rows = [];
  const latin = wsTokens(query);
  for (const it of items) {
    const url = (it && it.url) || '';
    const host = wsHost(url);
    if (!url || !host) continue;
    if (SEARCH_BLOCKED.some((b) => host.includes(b))) continue;
    // 相关性闸门：仅当查询含英文技术词时启用，标题/摘要/URL 至少命中一个词
    if (latin.length) {
      const hay = ((it.title || '') + ' ' + (it.snippet || '') + ' ' + url).toLowerCase();
      if (!latin.some((w) => hay.includes(w))) continue;
    }
    const title = wsClip(it.title || '', 90);
    if (!title) continue;
    const tkey = title.toLowerCase().replace(/[^\u4e00-\u9fffa-z0-9]/g, '').slice(0, 14);
    if (tkey.length >= 6 && seenTitle.has(tkey)) continue;
    const ukey = host + url.replace(/https?:\/\/[^/]+/, '').replace(/\/+$/, '');
    if (seenUrl.has(ukey)) continue;
    seenUrl.add(ukey);
    seenTitle.add(tkey);
    rows.push({ title, url, snippet: wsClip(it.snippet || '', SEARCH_SNIPPET) });
    if (rows.length >= limit) break;
  }
  return rows;
}

async function fetchJsonSafe(url, opts, ms) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(ms) });
  return res;
}

/** AnySearch：有 key 走 key，401/403/429 自动去掉 Authorization 降级为匿名额度 */
async function wsAnySearch(query, env) {
  const key = String((env && (env.ANYSEARCH_KEY || env.ANYSEARCH_API_KEY)) || '').trim();
  const body = {
    query,
    max_results: SEARCH_MAX,
    language: /[\u4e00-\u9fff]/.test(query) ? 'zh-CN' : 'en-US',
    format: 'json',
  };

  async function call(withKey) {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (withKey) headers.Authorization = 'Bearer ' + key;
    const res = await fetchJsonSafe('https://api.anysearch.com/v1/search', {
      method: 'POST', headers, body: JSON.stringify(body),
    }, 15000);
    let j = null;
    try { j = await res.json(); } catch (e) {}
    return { status: res.status, j };
  }

  let r = { status: 0, j: null };
  try {
    r = await call(!!key);
  } catch (e) {
    return { ok: false, reason: 'network: ' + ((e && e.message) || e), rows: [], keyed: !!key };
  }

  let usedKey = !!key;
  if (key && [401, 403, 429, 402].includes(r.status)) {
    // 官方明确：带 Authorization 但 key 无效不会降级，必须自己重试匿名
    try { r = await call(false); usedKey = false; } catch (e) {
      return { ok: false, reason: 'network: ' + ((e && e.message) || e), rows: [], keyed: !!key };
    }
  }

  if (r.status === 429) return { ok: false, reason: 'rate_limit', rows: [], keyed: usedKey };
  if (!r.status || r.status >= 400) return { ok: false, reason: 'http ' + r.status, rows: [], keyed: usedKey };
  const d = r.j && r.j.data;
  const list = (d && d.results) || [];
  const rows = wsPick(list.map((x) => ({ url: x.url, title: x.title, snippet: x.snippet })), query, SEARCH_MAX);
  return { ok: rows.length > 0, reason: rows.length ? '' : 'empty', rows, keyed: usedKey, ms: d && d.metadata && d.metadata.search_time_ms };
}

/** Firecrawl keyless（无需 API key，按 IP 每日限额，超额返回 429） */
async function wsFirecrawl(query) {
  let res;
  try {
    res = await fetchJsonSafe('https://api.firecrawl.dev/v2/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, limit: SEARCH_MAX, sources: ['web'] }),
    }, 12000);
  } catch (e) {
    return { ok: false, reason: 'network: ' + ((e && e.message) || e), rows: [] };
  }
  if (res.status === 429) return { ok: false, reason: 'rate_limit', rows: [] };
  if (!res.ok) return { ok: false, reason: 'http ' + res.status, rows: [] };
  const j = await res.json().catch(() => null);
  const web = (j && j.data && j.data.web) || [];
  const rows = wsPick(web.map((x) => ({ url: x.url, title: x.title, snippet: x.description })), query, SEARCH_MAX);
  return { ok: rows.length > 0, reason: rows.length ? '' : 'empty', rows };
}

/** Bing 新闻 RSS：时事/政策/产品动态，实测能出真实中文结果 */
async function wsBingNews(query) {
  let res;
  try {
    res = await fetchJsonSafe('https://www.bing.com/news/search?q=' + encodeURIComponent(query) + '&format=RSS', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' },
    }, 4000);
  } catch (e) { return []; }
  if (!res.ok) return [];
  const text = await res.text();
  const items = [];
  for (const m of text.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = m[1];
    const title = (body.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    let link = (body.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '';
    const desc = (body.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || '';
    link = link.replace(/&amp;/g, '&').trim();
    try {
      const u = new URL(link);
      const inner = u.searchParams.get('url');
      if (inner && /^https?:\/\//i.test(inner)) link = inner;
    } catch (e) {}
    items.push({ url: link, title: wsClean(title), snippet: desc });
  }
  return wsPick(items, query, SEARCH_MAX);
}

/** 维基百科 REST（实体/概念） */
async function wsWiki(query, lang) {
  const host = lang === 'zh' ? 'zh.wikipedia.org' : 'en.wikipedia.org';
  let res;
  try {
    res = await fetchJsonSafe(`https://${host}/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=4`, {
      headers: { 'User-Agent': 'yaonet-search/1.0' },
    }, 3500);
  } catch (e) { return []; }
  if (!res.ok) return [];
  const j = await res.json().catch(() => null);
  const pages = (j && j.pages) || [];
  return wsPick(pages.map((p) => ({
    url: `https://${host}/wiki/${encodeURIComponent(p.key || p.title)}`,
    title: p.title,
    snippet: p.description || p.excerpt || '',
  })), query, 3);
}

/** MDN 官方文档（代码类查询） */
async function wsMdn(query) {
  const lang = /[\u4e00-\u9fff]/.test(query) ? 'zh-CN' : 'en-US';
  let res;
  try {
    res = await fetchJsonSafe(`https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(query)}&locale=${lang}`, {
      headers: { 'User-Agent': 'yaonet-search/1.0' },
    }, 3500);
  } catch (e) { return []; }
  if (!res.ok) return [];
  const j = await res.json().catch(() => null);
  const docs = (j && j.documents) || [];
  return wsPick(docs.map((d) => ({
    url: 'https://developer.mozilla.org' + (d.mdn_url || ''),
    title: d.title,
    snippet: d.summary || '',
  })), query, 3);
}

async function searchDuckDuckGo(query, env) {
  if (!query || !String(query).trim()) return '搜索关键词为空。';
  query = String(query).trim();
  const t0 = Date.now();

  const [anyr, fcr] = await Promise.all([
    wsAnySearch(query, env).catch((e) => ({ ok: false, reason: 'error', rows: [] })),
    wsFirecrawl(query).catch((e) => ({ ok: false, reason: 'error', rows: [] })),
  ]);
  let rows = wsPick([].concat(anyr.rows || [], fcr.rows || []), query, SEARCH_MAX);
  const srcParts = [];
  if (anyr.rows && anyr.rows.length) srcParts.push('AnySearch' + (anyr.keyed ? '(key)' : '(匿名)'));
  if (fcr.rows && fcr.rows.length) srcParts.push('Firecrawl(keyless)');
  let source = srcParts.join(' + ');

  if (!rows.length) {
    const codey = /(api|sdk|bug|error|code|js|javascript|typescript|python|react|vue|node|docker|git|sql|worker|http|server|linux|php|rust|golang|deploy|install|npm|css|html|database|redis|k8s|compose|function|array|use[a-z]+)/i.test(query);
    const parts = await Promise.all([
      wsBingNews(query).catch(() => []),
      wsWiki(query, 'zh').catch(() => []),
      /[a-z]{2,}/.test(query.toLowerCase()) ? wsWiki(query, 'en').catch(() => []) : Promise.resolve([]),
      codey ? wsMdn(query).catch(() => []) : Promise.resolve([]),
    ]);
    rows = wsPick(parts.flat(), query, SEARCH_MAX);
    source = rows.length ? 'BingNews/Wikipedia/MDN' : 'none';
  }

  if (!rows.length) {
    return `没有检索到「${query}」的可靠结果（搜索源返回空或限流）。请如实告知用户没查到，不要编造或凭记忆断言实时信息。`;
  }

  const head = `搜索「${query}」共 ${rows.length} 条（源: ${source}，${Math.round((Date.now() - t0) / 100) / 10}s）：`;
  const body = rows.map((r, i) => {
    const lines = [`${i + 1}. ${r.title}`, `   ${r.url}`];
    if (r.snippet) lines.push(`   ${r.snippet}`);
    return lines.join('\n');
  }).join('\n');
  return head + '\n' + body + '\n引用时请附上对应链接；摘要不足以回答时不要猜测细节。';
}

/* ==================== AI 流式通信（保持不变） ==================== */
/* ==================== 双协议引擎 ====================
   AMD TokenFactory 在 OpenAI 协议(/chat/completions)下会把思维链剥掉，只留 reasoning_tokens 计数；
   而 Anthropic 协议(/v1/messages)会完整回传 thinking block。
   因此协议做成可选：用户/环境变量明确指定 openai 或 anthropic；auto 时无工具走 anthropic、有工具走 openai。 */
function normalizeProto(v) {
  const t = String(v || '').trim().toLowerCase();
  if (t === 'anthropic' || t === 'claude' || t === 'messages') return 'anthropic';
  return 'openai';
}

// data URL -> Anthropic 图片块；http 链接无法直接读，降级成一句说明
function toAnthropicContent(content) {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return String(content);
  const out = [];
  for (const p of content) {
    if (!p) continue;
    if (p.type === 'text') { if (p.text) out.push({ type: 'text', text: String(p.text) }); continue; }
    if (p.type === 'image_url') {
      const url = String((p.image_url && p.image_url.url) || '');
      const m = /^data:([^;]+);base64,(.+)$/s.exec(url);
      if (m) out.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
      else out.push({ type: 'text', text: '[图片链接已省略]' });
    }
  }
  if (!out.length) out.push({ type: 'text', text: '(空)' });
  return out;
}

async function streamAnthropicMessages(messages, env, { tools, onDelta, onReasoning, signal, model, maxTokens, HARD_MS } = {}) {
  const base = String(env.AI_BASE_URL || '').replace(/\/+$/, '');
  const sysParts = [];
  const msgs = [];
  for (const m of messages || []) {
    if (!m) continue;
    if (m.role === 'system') {
      const t = typeof m.content === 'string' ? m.content : '';
      if (t.trim()) sysParts.push(t);
      continue;
    }
    if (m.role === 'tool') {
      msgs.push({
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: String(m.tool_call_id || 'x'), content: String(m.content == null ? '(空)' : m.content) }],
      });
      continue;
    }
    if (m.role === 'assistant') {
      const blocks = [];
      const txt = typeof m.content === 'string' ? m.content : '';
      if (txt.trim()) blocks.push({ type: 'text', text: txt });
      if (Array.isArray(m.tool_calls)) {
        for (const tc of m.tool_calls) {
          if (!tc) continue;
          let input = {};
          try { input = JSON.parse((tc.function && tc.function.arguments) || '{}') || {}; } catch (e) { input = {}; }
          blocks.push({ type: 'tool_use', id: String(tc.id || ''), name: String((tc.function && tc.function.name) || ''), input });
        }
      }
      if (!blocks.length) continue;
      msgs.push({ role: 'assistant', content: blocks });
      continue;
    }
    // user
    const c = toAnthropicContent(m.content);
    if (typeof c === 'string' && !c.trim()) continue;
    msgs.push({ role: 'user', content: c });
  }
  if (!msgs.length) throw new Error('空对话，跳过 Anthropic');

  const uniqueTools = [];
  const seenTool = new Set();
  for (const t of tools || []) {
    const fn = t && t.function;
    if (!fn || !fn.name || seenTool.has(fn.name)) continue;
    seenTool.add(fn.name);
    uniqueTools.push({ name: fn.name, description: String(fn.description || ''), input_schema: fn.parameters || { type: 'object', properties: {} } });
  }

  const mt = Math.min(Math.max(1024, Number(maxTokens) || 8192), 16000);
  // 默认流式（与 OpenAI 通道对齐）。个别上游会吐几个字就静默挂住，
  // 这里用空闲超时兜底：静默超过阈值就判定流中断，保留已收内容并补一次正文。
  // ANTH_STREAM=0 可单独关闭该协议的流式。
  const useStream = String(env.ANTH_STREAM || '1') !== '0';
  const body = { model: model || env.AI_MODEL, max_tokens: mt, messages: msgs, stream: useStream };
  if (sysParts.length) body.system = sysParts.join('\n\n');
  // thinking 与 tools 同时开启时，Anthropic 要求把上一轮的 thinking block（含 signature）原样回传，
  // 我们目前不保存 signature，所以有工具时只走纯工具模式，保证调用链稳定。
  // 带工具时也开启 thinking：网关不校验历史 thinking 签名，可正常共存；
  // 若某个上游要求回传签名而拒绝，下面会在 400 时自动降级重试。
  body.thinking = { type: 'enabled', budget_tokens: Math.max(1024, Math.min(4096, Math.floor(mt / 2))) };
  if (uniqueTools.length) {
    body.tools = uniqueTools;
    body.tool_choice = { type: 'auto' };
  }

  const hard = Math.max(30000, Number(HARD_MS) || 120000);
  const post = () => fetch(base + '/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': String(env.AI_API_KEY || ''), 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(hard)]) : AbortSignal.timeout(hard),
  });
  let res = await post();
  if (!res.ok) {
    const t = await res.text();
    // 上游要求回传 thinking 签名时，去掉 thinking 再试一次，保证有回答
    if (res.status === 400 && body.thinking && /thinking|signature|budget_tokens/i.test(t)) {
      console.log('[anth] 去掉 thinking 重试: ' + t.slice(0, 120));
      delete body.thinking;
      res = await post();
      if (!res.ok) {
        const t2 = await res.text();
        throw new Error('HTTP ' + res.status + ' ' + t2.slice(0, 180));
      }
    } else {
      throw new Error('HTTP ' + res.status + ' ' + t.slice(0, 180));
    }
  }

  let content = '', reason = '', finishReason = '', upstreamErr = '';
  const toolCalls = [];
  const ctype = String(res.headers.get('content-type') || '');

  // 上游偶发忽略 stream:true，直接回整包 JSON
  if (ctype.indexOf('application/json') !== -1) {
    const j = await res.json();
    // 分段回放：前端仍是渐进出现，而不是憋一大段一次性插入
    const replay = (full, cb) => {
      if (!full) return;
      const stepN = Math.max(80, Math.ceil(full.length / 10));
      for (let i = 0; i < full.length; i += stepN) cb(full.slice(i, i + stepN));
    };
    for (const b of j.content || []) {
      if (b.type === 'thinking' && b.thinking) {
        reason += b.thinking;
        if (onReasoning) replay(b.thinking, onReasoning);
      } else if (b.type === 'text' && b.text) {
        content += b.text;
        if (onDelta) replay(b.text, onDelta);
      } else if (b.type === 'tool_use') {
        toolCalls.push({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } });
      }
    }
    finishReason = j.stop_reason || 'stop';
    if (finishReason === 'tool_use') finishReason = 'tool_calls';
    console.log('[anth] (json) content=' + content.length + ' reason=' + reason.length + ' tools=' + toolCalls.length);
    return { content, toolCalls, finishReason };
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buffer = '';
  const started = Date.now();
  const idleMs = Math.max(4000, Number(env.ANTH_IDLE_MS) || 10000);
  let lastProgress = Date.now();
  let stalled = false;
  // 流式下 tool_use 的参数是分片 JSON，需要按 block 累积
  const blockState = {};
  const handleEvt = (js) => {
    let ev;
    try { ev = JSON.parse(js); } catch (e) { return; }
    if (ev.type === 'content_block_start') {
      const b = ev.content_block || {};
      blockState[ev.index] = { type: b.type, id: b.id, name: b.name, text: b.text || '', thinking: b.thinking || '', json: '' };
      if (b.type === 'text' && b.text) { content += b.text; onDelta && onDelta(b.text); }
      if (b.type === 'thinking' && b.thinking) { reason += b.thinking; onReasoning && onReasoning(b.thinking); }
    } else if (ev.type === 'content_block_delta') {
      const d = ev.delta || {};
      const st = blockState[ev.index] || (blockState[ev.index] = { json: '' });
      if (d.type === 'thinking_delta' && d.thinking) { reason += d.thinking; onReasoning && onReasoning(d.thinking); }
      else if (d.type === 'text_delta' && d.text) { content += d.text; onDelta && onDelta(d.text); }
      else if (d.type === 'input_json_delta' && d.partial_json) { st.json = (st.json || '') + d.partial_json; }
    } else if (ev.type === 'content_block_stop') {
      const st = blockState[ev.index];
      if (st && st.type === 'tool_use') {
        let input = {};
        try { input = JSON.parse(st.json || '{}') || {}; } catch (e) { input = {}; }
        toolCalls.push({ id: st.id, type: 'function', function: { name: st.name, arguments: JSON.stringify(input) } });
      }
    } else if (ev.type === 'message_delta') {
      const sr = (ev.delta && ev.delta.stop_reason) || '';
      if (sr) finishReason = sr;
    } else if (ev.type === 'error') {
      upstreamErr = JSON.stringify(ev.error || ev).slice(0, 200);
    }
  };

  // 同一个流只允许一个 pending read：这里复用同一个 promise，超时不会叠加第二次 read
  let pendingRead = reader.read();
  while (true) {
    if (Date.now() - started > hard) { stalled = true; break; }
    if (Date.now() - lastProgress > idleMs) { stalled = true; break; }
    const race = await Promise.race([
      pendingRead.then((v) => ({ __v: v })),
      new Promise((r) => setTimeout(() => r({ __idle: true }), Math.min(3000, idleMs))),
    ]);
    if (race && race.__idle) continue;
    const { done, value } = race.__v;
    if (done) break;
    pendingRead = reader.read();
    lastProgress = Date.now();
    buffer += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).replace(/\r$/, '');
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const js = line.slice(5).trim();
      if (!js || js === '[DONE]') continue;
      handleEvt(js);
    }
  }
  try { await reader.cancel(); } catch (e) {}
  if (upstreamErr) throw new Error('上游拒绝：' + upstreamErr);

  // 只产出思考、没有正文（或流提前中断）：补一次非流式请求，拿到真正的回答
  if (!content.trim() && !toolCalls.length) {
    try {
      const plain = { model: body.model, max_tokens: Math.min(mt, 4096), messages: msgs };
      if (body.system) plain.system = body.system;
      plain.messages = [...msgs, { role: 'user', content: '请直接给出最终答案，不要重复推理过程。' }];
      const r2 = await fetch(base + '/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': String(env.AI_API_KEY || ''), 'anthropic-version': '2023-06-01' },
        body: JSON.stringify(plain),
        signal: AbortSignal.timeout(45000),
      });
      if (r2.ok) {
        const j2 = await r2.json();
        for (const b of j2.content || []) {
          if (b.type === 'text' && b.text) { content += b.text; onDelta && onDelta(b.text); }
          else if (b.type === 'tool_use') {
            toolCalls.push({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } });
          }
        }
        if (j2.stop_reason) finishReason = j2.stop_reason;
        console.log('[anth] 补正文 len=' + content.length);
      }
    } catch (e) {
      console.log('[anth] 补正文失败: ' + String((e && e.message) || e).slice(0, 120));
    }
  }

  if (finishReason === 'tool_use') finishReason = 'tool_calls';
  if (!finishReason) finishReason = stalled ? 'incomplete' : 'stop';
  console.log('[anth] content=' + content.length + ' reason=' + reason.length + ' tools=' + toolCalls.length + ' finish=' + finishReason);
  return { content, toolCalls, finishReason };
}

/* 统一入口：所有模型调用都走这里，按协议分发 */
async function callModel(messages, env, opts = {}) {
  const proto = normalizeProto(env.AI_PROTO);
  if (proto === 'anthropic') return await streamAnthropicMessages(messages, env, opts);
  if (proto === 'openai') return await streamCompletion(messages, env, opts);
  // 只支持两种协议：未显式选 Anthropic 的一律走 OpenAI 兼容通道
  return await streamCompletion(messages, env, opts);
}

async function streamCompletion(messages, env, { tools, onDelta, onReasoning, signal, model, temperature } = {}) {
  if (!env.AI_BASE_URL || !env.AI_API_KEY) throw new Error('AI 配置缺失');
  // 输出上限不再卡在 8K：推理模型会把额度烧在思考上，正文就成空的了。
  // 默认给到 65535，上游若嫌大（400 里会提 max_tokens/too large），自动对半退让，不影响正常请求。
  let maxTokens = Math.max(1024, Number(env.MAX_OUTPUT_TOKENS) || 65535);
  // 整个请求（含读流）的硬上限。必须放在函数作用域：读流循环在 for 之外，作用域内声明会取不到
  const HARD_MS = Math.max(30000, Number(env.AI_HARD_MS) || 120000);

  const safeMessages = messages
    .filter((m) => {
      if (!m) return false;
      // 空正文且没有工具调用的 assistant 消息：严格的上游网关会整条拒绝（Validation error: message content cannot be empty）
      if (m.role === 'assistant' && !String(m.content || '').trim() && !(Array.isArray(m.tool_calls) && m.tool_calls.length)) return false;
      return true;
    })
    .map((m) => {
      const { _img, ...rest } = m;
      // tool 消息不能删（会破坏 tool_call 配对），空内容补一个占位字符
      if (rest.role === 'tool' && !String(rest.content || '').trim()) rest.content = '(空)';
      if (rest.content == null) rest.content = '';
      return rest;
    });
  const body = { model: model || env.AI_MODEL, messages: safeMessages, stream: true, max_tokens: maxTokens };
  const temp = temperature == null ? undefined : Number(temperature);
  if (Number.isFinite(temp)) body.temperature = temp;
  if (tools && tools.length) {
    // 同一批工具里出现同名函数时，严格的网关会整条拒绝（Tool names must be unique）
    const seen = new Set();
    const uniq = [];
    for (const t of tools) {
      const fn = t && t.function;
      const nm = fn && fn.name;
      if (!nm || seen.has(nm)) continue;
      seen.add(nm);
      uniq.push(t);
    }
    body.tools = uniq;
    body.tool_choice = 'auto';
  }
  const base = String(env.AI_BASE_URL).replace(/\/+$/, '');

  let res = null;
  let lastErr = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    body.max_tokens = maxTokens;
    // 上游整体超时：必须在整个请求（含读流）上生效。
    // 这里不能用 setTimeout —— Workflow 的 step 里 JS 定时器不可靠，永远不触发，请求就无限挂着。
    const hardSig = AbortSignal.timeout(HARD_MS);
    const sig = signal ? AbortSignal.any([signal, hardSig]) : hardSig;
    try {
      res = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.AI_API_KEY },
        body: JSON.stringify(body),
        signal: sig,
      });
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (isAbortError(e)) throw new Error(`上游 ${Math.round(HARD_MS / 1000)} 秒无响应（超时）`);
      throw new Error(`AI 接口网络错误：${e.message}`);
    }
    if (res.ok) break;
    lastErr = await res.text();
    // 只对“上限太大”这一种情况退让，别把真正的参数错也重试掉
    if (maxTokens > 8192 && /max_tokens|max output|too large|context length|exceed/i.test(lastErr)) {
      maxTokens = Math.floor(maxTokens / 2);
      res = null;
      continue;
    }
    throw new Error(lastErr || 'AI 接口报错');
  }
  if (!res || !res.ok) throw new Error(lastErr || 'AI 接口报错');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', content = '', finishReason = '';
  const toolCalls = [];

  function handleLine(line) {
    if (!line.startsWith('data:')) return;
    const p = line.slice(5).trim();
    if (!p || p === '[DONE]') return;
    let chunk;
    try { chunk = JSON.parse(p); } catch (e) { return; }
    // 上游把错误塞进 SSE（event: error / data 里带 error 字段），原来被静默忽略 → 表现为“跑完但 0 字”
    if (chunk && chunk.error) {
      const em = (chunk.error && (chunk.error.message || chunk.error.type)) || JSON.stringify(chunk.error);
      throw new Error('上游拒绝：' + String(em).slice(0, 300));
    }
    const choice = chunk.choices && chunk.choices[0];
    if (!choice) return;
    const delta = choice.delta || {};

    if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) { lastProgress = Date.now(); onReasoning && onReasoning(delta.reasoning_content); }
    if (typeof delta.content === 'string' && delta.content) { content += delta.content; lastProgress = Date.now(); onDelta && onDelta(delta.content); }

    if (Array.isArray(delta.tool_calls)) {
      for (const tc of delta.tool_calls) {
        const i = tc.index != null ? tc.index : toolCalls.length;
        if (!toolCalls[i]) toolCalls[i] = { id: '', type: 'function', function: { name: '', arguments: '' } };
        if (tc.id) toolCalls[i].id = tc.id;
        if (tc.function?.name) toolCalls[i].function.name += tc.function.name;
        if (tc.function?.arguments) toolCalls[i].function.arguments += tc.function.arguments;
      }
    }
    if (choice.finish_reason) finishReason = choice.finish_reason;
  }

  // 有的上游（例如 Radeon 网关）吐完正文后既不发 finish_reason 也不发 [DONE]，连接一直挂着。
  // 没有空闲超时的话这里会永远等下去，前端就是“一直在跑、什么也不出”。
  const IDLE_MS = Math.max(5000, Number(env.AI_IDLE_MS) || 20000);
  const hardDeadline = Date.now() + HARD_MS;
  let sawData = false;
  let lastProgress = Date.now();
  while (true) {
    let race;
    try {
      race = await Promise.race([
        reader.read().then((r) => ({ r })),
        new Promise((res) => setTimeout(() => res({ idle: true }), IDLE_MS)),
      ]);
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (isAbortError(e)) throw new Error(`上游 ${Math.round(IDLE_MS / 1000)} 秒无响应（超时）`);
      throw e;
    }
    if (Date.now() > hardDeadline) {
      if (content || finishReason || toolCalls.length) { try { await reader.cancel(); } catch (e) {} break; }
      throw new Error(`上游 ${Math.round(HARD_MS / 1000)} 秒没有产出任何内容`);
    }
    if (race.idle) {
      // 已经收到过数据：当上游“静默结束”，用已拿到的内容正常返回
      if (sawData || content || finishReason || toolCalls.length) {
        try { await reader.cancel(); } catch (e) {}
        break;
      }
      throw new Error(`上游 ${Math.round(IDLE_MS / 1000)} 秒没有任何数据（连接空转）`);
    }
    const { done, value } = race.r;
    if (done) break;
    sawData = true;
    if ((content || finishReason || toolCalls.length) && Date.now() - lastProgress > 25000) {
      try { await reader.cancel(); } catch (e) {}
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      handleLine(buffer.slice(0, nl).replace(/\r$/, ''));
      buffer = buffer.slice(nl + 1);
    }
  }
  if (buffer.trim()) handleLine(buffer);

  // 流式一点内容都没给（只发了空包或直接挂断）：用非流式再要一次，避免“跑完 0 字”
  if (!content && !finishReason && !toolCalls.filter(Boolean).length) {
    try {
      const plain = { ...body, stream: false };
      const res2 = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.AI_API_KEY },
        body: JSON.stringify(plain),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
      });
      if (res2.ok) {
        const j = await res2.json();
        const ch0 = (j.choices && j.choices[0]) || null;
        const m = ch0 && ch0.message;
        if (m) {
          const c = typeof m.content === 'string' ? m.content : '';
          if (c) { content = c; onDelta && onDelta(c); }
          if (typeof m.reasoning_content === 'string' && m.reasoning_content) onReasoning && onReasoning(m.reasoning_content);
          if (Array.isArray(m.tool_calls) && m.tool_calls.length) toolCalls.push(...m.tool_calls);
          finishReason = ch0.finish_reason || 'stop';
        }
      }
    } catch (e) {
      console.log('[stream] fallback failed err=' + String((e && e.name) || 'Error'));
    }
  }

  return { content, toolCalls: toolCalls.filter(Boolean), finishReason };
}

// ==================== 基础与数据库（保持不变） ====================
/* ==================== 图片只带一次 ==================== */
// 客户端每轮都会把整段历史（含 base64 图）发上来：只保留最后一条 user 消息里的图，
// 更早的图替换成一行占位文字，避免同一张图在每轮请求里重复上传、重复计费。
function trimHistoryImages(msgs) {
  let lastUserIdx = -1;
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (msgs[i] && msgs[i].role === 'user') { lastUserIdx = i; break; }
  }
  return msgs.map((m, i) => {
    if (!m || !Array.isArray(m.content)) return m;
    const imgs = m.content.filter((part) => part && part.type === 'image_url');
    if (!imgs.length || i === lastUserIdx) return m;
    const rest = m.content.filter((part) => part && part.type !== 'image_url');
    rest.push({ type: 'text', text: `[此前上传的 ${imgs.length} 张图片已省略，需要时请让用户重新发送]` });
    return { ...m, content: rest };
  });
}

// 工具截图同样只喂一轮：round R 的请求只带 round R-1 产生的图，更早的降级成文字
function pruneOldImages(convo, keepRound) {
  let dropped = 0;
  for (const m of convo) {
    if (!m || !m._img) continue;
    if (m._imgRound === keepRound) continue;
    const n = Array.isArray(m.content) ? m.content.filter((x) => x && x.type === 'image_url').length : 1;
    m.content = [{ type: 'text', text: `[此前 ${n} 张屏幕截图已省略，如需再次查看请重新截图]` }];
    delete m._img;
    delete m._imgRound;
    dropped += 1;
  }
  return dropped;
}

function normalizeMessages(raw) { return raw.filter(m => ['user', 'assistant', 'tool', 'system'].includes(m.role)); }
function extractText(c) { return typeof c === 'string' ? c : c.filter(p => p.type === 'text').map(p => p.text).join('\n'); }
function extractImages(c) { return Array.isArray(c) ? c.filter(p => p.type === 'image_url').map(p => p.image_url.url) : []; }

// 把工具结果里的内联 data URL 摘出来：文本留给对话/数据库，像素单独一次性下发
// 一张截图现在会带两张图：纯图 + 标注图。这里全部抽出来，按原顺序喂给模型。
// 工具报错回传给模型时的裁剪：Python/curl 的 stderr 开头全是栈帧，真正有用的是最后一两行
// （异常类型 + 原因）。按“首行 + 末几行”截，别把最有信息量的那行切掉。
function clipToolError(raw, max = 800) {
  const s = String(raw || '').replace(/\r/g, '').trim();
  if (!s) return '(无错误输出)';
  if (s.length <= max) return s;
  const lines = s.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
  if (lines.length <= 6) return s.slice(0, max) + '…';
  const head = lines.slice(0, 2);
  const tail = lines.slice(-4);
  const skipped = lines.length - head.length - tail.length;
  let out = `${head.join('\n')}\n…（略去中间 ${skipped} 行栈帧）…\n${tail.join('\n')}`;
  if (out.length > max) out = out.slice(0, max) + '…';
  return out;
}

// 只在错误类型能确定时给一句有信息量的诊断，不再套通用分派模板
function toolErrorHint(raw) {
  const s = String(raw || '');
  if (/URLError|Connection refused|Errno 111|ECONNREFUSED/i.test(s)) return '（连不上本机服务：CDP 端口或代理进程没起，先 shell 看进程和端口）';
  if (/Errno 113|No route to host|Network is unreachable/i.test(s)) return '（网络不可达，先 shell 查路由和出网）';
  if (/FileNotFoundError|No such file or directory/i.test(s)) return '（脚本或路径不存在，先 shell 确认实际路径）';
  if (/Timeout|timed out/i.test(s)) return '（超时，先 wait 1~2 秒再试一次）';
  return '';
}

function splitInlineImages(result) {
  if (typeof result !== 'string') return { text: result, images: [] };
  const re = /!\[([^\]]*?)\s*(\d{2,5})x(\d{2,5})\]\(data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)\)/gi;
  const images = [];
  let m;
  while ((m = re.exec(result))) {
    const b64 = m[5];
    images.push({
      label: m[1] || '',
      mime: m[4],
      data: b64,
      bytes: Math.floor((b64.length * 3) / 4),
      width: Number(m[2]) || 0,
      height: Number(m[3]) || 0,
    });
  }
  // 兜底：没有标准 markdown 图片但正文里夹着裸 data URL
  if (!images.length) {
    const bare = result.match(/data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)/i);
    if (!bare) return { text: result, images: [] };
    images.push({ label: '', mime: bare[1], data: bare[2], bytes: Math.floor((bare[2].length * 3) / 4), width: 0, height: 0 });
  }
  const text = result
    .replace(/!\[[^\]]*\]\(data:[^)\n]*\)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { text, images };
}

function splitInlineImage(result) {
  const { text, images } = splitInlineImages(result);
  return { text, image: images[0] || null, images };
}
async function withAuth(req, env, handler) { const a = await verifyAuth(req, env); if (!a) return json({ error: 'Unauthorized' }, 401, req, env); return handler(req, env, a); }
function json(obj, status, req, env) { return new Response(JSON.stringify(obj), { status, headers: { ...corsHeaders(), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }

// 删消息：只删本会话里确实属于该用户的那些 id，顺手把释放的字节记进 storage_stats。
// 分享是引用式的，所以这里不用去动 shares——那几条消息下一次被打开时自然显示"已删除"。
async function handleDeleteMessages(request, env) {
  return withAuth(request, env, async (req, env, auth) => {
    let body = {};
    try { body = await req.json(); } catch (e) {}
    const sid = String(body.session_id || '');
    const ids = Array.isArray(body.ids) ? body.ids.map((x) => Number(x)).filter(Number.isFinite) : [];
    if (!sid || !ids.length) return json({ error: '缺少参数' }, 400, req, env);
    if (!(await assertSessionOwner(env, sid, auth && auth.uid))) {
      return json({ error: '无权操作这个会话' }, 403, req, env);
    }
    const gone = [];
    let freed = 0;
    for (let i = 0; i < ids.length; i += 80) {
      const chunk = ids.slice(i, i + 80);
      let rows = [];
      try {
        const r = await env.DB.prepare(
          `SELECT id, size_bytes FROM messages WHERE session_id = ? AND id IN (${chunk.map(() => '?').join(',')})`
        ).bind(sid, ...chunk).all();
        rows = r.results || [];
      } catch (e) {}
      if (!rows.length) continue;
      for (const r of rows) freed += Number(r.size_bytes || 0);
      try {
        await env.DB.prepare(
          `DELETE FROM messages WHERE session_id = ? AND id IN (${chunk.map(() => '?').join(',')})`
        ).bind(sid, ...chunk).run();
      } catch (e) {}
      gone.push(...rows.map((r) => Number(r.id)));
    }
    if (freed) {
      try { await env.DB.prepare('UPDATE storage_stats SET total_bytes = MAX(0, total_bytes - ?) WHERE id = 1').bind(freed).run(); } catch (e) {}
    }
    return json({ deleted: gone, freed_bytes: freed }, 200, req, env);
  });
}

// ===== 分享短链 =====
// 只存纯文本、只活 24 小时或 7 天，过期就删。表很轻：一段 1KB 的回复 ≈ 10 行索引之外的数据。
const SHARE_MAX_LEN = 32 * 1024;
const SHARE_MIN_MINUTES = 1;
const SHARE_MAX_MINUTES = 7 * 24 * 60;
const SHARE_PER_USER = 50;
// 引用式分享：正文不复制进 shares，只记 message id，读取时回 messages 表捞。
// 好处是删了消息链接自然缺内容、全删就当场作废，s 表里只留 9 位 slug + 一串 id。
const SHARE_MAX_ITEMS = 300;
const SHARE_IMG_BUDGET = 700 * 1024;
let shareSchemaReady = false;
async function ensureShareTable(env) {
  if (shareSchemaReady) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shares (
    slug TEXT PRIMARY KEY,
    text TEXT NOT NULL,
    user_id TEXT,
    session_id TEXT,
    message_id INTEGER,
    message_ids TEXT,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    hits INTEGER NOT NULL DEFAULT 0
  )`).run();
  // 早先建过的表没有关联列，补上；删会话时靠 session_id 级联清
  for (const col of ['session_id TEXT', 'message_id INTEGER', 'message_ids TEXT']) {
    try { await env.DB.prepare(`ALTER TABLE shares ADD COLUMN ${col}`).run(); } catch (e) {}
  }
  try { await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_shares_exp ON shares (expires_at)').run(); } catch (e) {}
  shareSchemaReady = true;
}
function shareSlug() {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  const buf = new Uint8Array(9);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < 9; i++) out += abc[buf[i] % abc.length];
  return out;
}
async function handleShareCreate(request, env) {
  return withAuth(request, env, async (req, env, auth) => {
    let body = {};
    try { body = await req.json(); } catch (e) {}
    const uid = (auth && auth.uid) || '';
    const sid = String(body.session_id || '');
    let ids = Array.isArray(body.message_ids)
      ? body.message_ids.map((x) => Number(x)).filter(Number.isFinite)
      : [];
    ids = ids.slice(0, SHARE_MAX_ITEMS);
    const raw = String(body.text || '');
    if (!ids.length && !raw.trim()) return json({ error: '内容为空' }, 400, req, env);
    if (ids.length && !sid) return json({ error: '缺少 session_id' }, 400, req, env);
    // 时长粒度到分钟：1 分钟 ~ 7 天；老客户端传 ttl 也能认
    let minutes = Number(body.minutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      minutes = body.ttl === '7d' ? SHARE_MAX_MINUTES : (body.ttl === '24h' ? 1440 : 1440);
    }
    minutes = Math.round(Math.min(SHARE_MAX_MINUTES, Math.max(SHARE_MIN_MINUTES, minutes)));
    const ttlMs = minutes * 60 * 1000;
    const mid = Number(body.message_id);
    const now = Date.now();
    await ensureShareTable(env);
    if (sid && !(await assertSessionOwner(env, sid, uid))) {
      return json({ error: '无权分享这个会话' }, 403, req, env);
    }
    // 只认这个会话里真实存在的 id，别的 id 一律不写进去
    if (ids.length) {
      const found = [];
      for (let i = 0; i < ids.length; i += 80) {
        const chunk = ids.slice(i, i + 80);
        try {
          const r = await env.DB.prepare(
            `SELECT id FROM messages WHERE session_id = ? AND id IN (${chunk.map(() => '?').join(',')})`
          ).bind(sid, ...chunk).all();
          found.push(...(r.results || []).map((x) => Number(x.id)));
        } catch (e) {}
      }
      if (found.length !== ids.length) return json({ error: '有消息不存在，或者已经被删了' }, 400, req, env);
    }
    const text = ids.length ? '' : (raw.length > SHARE_MAX_LEN ? raw.slice(0, SHARE_MAX_LEN) : raw);
    const idsJson = ids.length ? JSON.stringify(ids) : null;
    // 懒清理：每次生成顺手把过期的删掉，不另开定时任务
    try { await env.DB.prepare('DELETE FROM shares WHERE expires_at < ?').bind(now).run(); } catch (e) {}
    let active = 0;
    try {
      const r = await env.DB.prepare('SELECT COUNT(*) AS c FROM shares WHERE user_id = ? AND expires_at > ?')
        .bind(uid, now).first();
      active = Number((r && r.c) || 0);
    } catch (e) {}
    if (active >= SHARE_PER_USER) return json({ error: '同时存在的分享太多了，等旧的过期再加' }, 429, req, env);
    let slug = '';
    for (let i = 0; i < 5 && !slug; i++) {
      const cand = shareSlug();
      try {
        await env.DB.prepare('INSERT INTO shares (slug, text, user_id, session_id, message_id, message_ids, created_at, expires_at, hits) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)')
          .bind(cand, text, uid, sid || null, ids.length === 1 ? ids[0] : (Number.isFinite(mid) ? mid : null),
            idsJson, now, now + ttlMs).run();
        slug = cand;
      } catch (e) {
        // 老表没有 message_ids 列：补上再重试，别让用户第一次点分享就 500
        if (/no such column|message_ids/i.test(String((e && e.message) || ''))) {
          try { await env.DB.prepare('ALTER TABLE shares ADD COLUMN message_ids TEXT').run(); } catch (e2) {}
        }
      }
    }
    if (!slug) return json({ error: '生成失败，请重试' }, 500, req, env);
    return json({
      slug,
      url: 'https://ai.yaonet.de5.net/s/' + slug,
      expires_at: now + ttlMs,
      minutes,
      items: ids.length || undefined
    }, 200, req, env);
  });
}

async function fetchMessagesByIds(env, ids) {
  const uniq = ids.filter((v, i) => ids.indexOf(v) === i);
  const out = [];
  for (let i = 0; i < uniq.length; i += 80) {
    const chunk = uniq.slice(i, i + 80);
    try {
      const { results } = await env.DB.prepare(
        `SELECT id, role, content, image_data, agent_mode, quote_preview FROM messages WHERE id IN (${chunk.map(() => '?').join(',')})`
      ).bind(...chunk).all();
      out.push(...(results || []));
    } catch (e) {}
  }
  return out;
}
async function handleShareGet(slug, request, env) {
  if (!/^[a-z2-9]{6,16}$/.test(slug)) return json({ error: 'not_found' }, 404, request, env);
  await ensureShareTable(env);
  await ensureQuoteColumns(env);
  let row = null;
  try {
    row = await env.DB.prepare('SELECT text, message_ids, created_at, expires_at FROM shares WHERE slug = ?').bind(slug).first();
  } catch (e) {
    // 列还没补上：补一次再查，老链接不能因为这次升级打不开
    try { await env.DB.prepare('ALTER TABLE shares ADD COLUMN message_ids TEXT').run(); } catch (e2) {}
    try {
      row = await env.DB.prepare('SELECT text, message_ids, created_at, expires_at FROM shares WHERE slug = ?').bind(slug).first();
    } catch (e3) {}
  }
  if (!row) return json({ error: 'not_found' }, 404, request, env);
  if (Number(row.expires_at) < Date.now()) {
    try { await env.DB.prepare('DELETE FROM shares WHERE slug = ?').bind(slug).run(); } catch (e) {}
    return json({ error: 'expired' }, 410, request, env);
  }
  env.DB.prepare('UPDATE shares SET hits = hits + 1 WHERE slug = ?').bind(slug).run().catch(() => {});
  let ids = [];
  try {
    const parsed = JSON.parse(row.message_ids || '[]');
    if (Array.isArray(parsed)) ids = parsed.map((x) => Number(x)).filter(Number.isFinite);
  } catch (e) {}
  if (ids.length) {
    const rows = await fetchMessagesByIds(env, ids);
    const byId = new Map(rows.map((r) => [Number(r.id), r]));
    let budget = SHARE_IMG_BUDGET;
    const msgs = ids.map((id) => {
      const r = byId.get(Number(id));
      // 消息被删了：不塌陷、不空白，占一行"此条已删除"
      if (!r) return { id, deleted: true };
      let images = [];
      if (r.image_data) {
        try {
          const p = JSON.parse(r.image_data);
          images = Array.isArray(p) ? p : [r.image_data];
        } catch (e) { images = [r.image_data]; }
      }
      images = images.filter((x) => typeof x === 'string' && x).slice(0, 4);
      const kept = [];
      for (const src of images) {
        if (src.length > budget) continue;
        budget -= src.length;
        kept.push(src);
      }
      return {
        id,
        role: r.role === 'user' ? 'user' : 'assistant',
        text: r.content || '',
        images: kept,
        agent: !!r.agent_mode,
        quotePreview: r.quote_preview || ''
      };
    });
    if (!msgs.some((m) => !m.deleted)) {
      // 一条都不剩：这条链接当场作废，不用等过期
      return json({ error: 'gone' }, 404, request, env);
    }
    return json({
      kind: 'thread', v: 3, messages: msgs,
      created_at: row.created_at, expires_at: row.expires_at
    }, 200, request, env);
  }
  return json({ text: row.text, created_at: row.created_at, expires_at: row.expires_at }, 200, request, env);
}

function corsHeaders() { return { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' }; }
function sseHeaders() { return { ...corsHeaders(), 'Content-Type': 'text/event-stream; charset=utf-8', 'Connection': 'keep-alive' }; }
function abortError() { const e = new Error('Abort'); e.name = 'AbortError'; return e; }
function isAbortError(e) { return e && e.name === 'AbortError'; }

// ★ 现在会校验 exp；支持 Authorization 头或 ?token=（供 audio/流式场景使用）
async function verifyAuth(request, env) {
  let raw = '';
  const header = request.headers.get('authorization') || '';
  if (header.startsWith('Bearer ')) raw = header.slice(7).trim();
  if (!raw) {
    try {
      const u = new URL(request.url);
      raw = (u.searchParams.get('token') || '').trim();
    } catch (e) {}
  }
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!timingSafeEqual(sig, await hmacSign(env.AUTH_SECRET || 'fallback-key', body))) return null;
  try {
    const payload = JSON.parse(atob(body));
    // 没有 uid 的是单账号时代的旧票，直接作废，强制重新登录（TTS 票走独立校验，不受影响）
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now() || !payload.uid) return null;
    return payload;
  } catch (e) { return null; }
}
async function signToken(payload, env, ttlMs) {
  const ttl = typeof ttlMs === 'number' ? ttlMs : TOKEN_TTL_MS;
  const data = { ...payload, exp: Date.now() + ttl };
  const body = btoa(JSON.stringify(data));
  return body + '.' + await hmacSign(env.AUTH_SECRET || 'fallback-key', body);
}
async function hmacSign(secret, data) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}
function timingSafeEqual(a, b) { return a === b; }
function textBytes(s) { return new TextEncoder().encode(s || '').length; }

/* ==================== YN One 统一登录（OAuth 2.0 授权码 + PKCE） ==================== */
/*
 * 账号身份的权威来源是 one.yaonet.de5.net。
 * 本服务只保留自己的 users 表（额度、用量、AI Key），用同一个 user id 与 One 对齐，
 * 所以老账号迁移后额度、会话、历史消息一条都不用搬。
 */
const ONE_COOKIE = 'ai_oauth';

function oneBase(env) {
  return String(env.ONE_BASE || 'https://one.yaonet.de5.net').replace(/\/+$/, '');
}

function oneRedirectUri(request, env) {
  if (env.ONE_REDIRECT_URI) return String(env.ONE_REDIRECT_URI);
  return new URL(request.url).origin + '/api/auth/callback';
}

function parseCookies(request) {
  const raw = request.headers.get('Cookie') || '';
  const out = {};
  raw.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) return;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

async function sha256B64url(text) {
  const bits = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64(bits).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function oauthFail(request, env, msg, code) {
  const dest = new URL('/', new URL(request.url).origin);
  dest.searchParams.set('oauth_error', msg);
  if (code) dest.searchParams.set('oauth_code', code);
  return new Response(null, {
    status: 302,
    headers: { Location: dest.toString(), 'Set-Cookie': `${ONE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` },
  });
}

async function handleOneLogin(request, env) {
  const state = randHex(16);
  const verifier = randHex(32);
  const challenge = await sha256B64url(verifier);
  const target = new URL(oneBase(env) + '/oauth/authorize');
  target.searchParams.set('response_type', 'code');
  target.searchParams.set('client_id', env.ONE_CLIENT_ID || 'yaonet-ai');
  target.searchParams.set('redirect_uri', oneRedirectUri(request, env));
  target.searchParams.set('scope', 'profile');
  target.searchParams.set('state', state);
  target.searchParams.set('code_challenge', challenge);
  target.searchParams.set('code_challenge_method', 'S256');
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      // state 与 PKCE verifier 存在 HttpOnly cookie 里，回调时比对，防伪造与串码
      'Set-Cookie': `${ONE_COOKIE}=${state}.${verifier}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}

async function handleOneCallback(request, env) {
  const url = new URL(request.url);
  const err = url.searchParams.get('error');
  if (err) return oauthFail(request, env, err === 'access_denied' ? '你拒绝了授权' : '统一登录失败', err);

  const code = url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const cookie = parseCookies(request)[ONE_COOKIE] || '';
  const dot = cookie.indexOf('.');
  const savedState = dot > 0 ? cookie.slice(0, dot) : '';
  const verifier = dot > 0 ? cookie.slice(dot + 1) : '';

  if (!code || !state || !savedState || !verifier || !timingSafeEqual(state, savedState)) {
    return oauthFail(request, env, '登录校验未通过，请重试', 'state_mismatch');
  }

  let payload;
  try {
    const res = await fetch(oneBase(env) + '/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        redirect_uri: oneRedirectUri(request, env),
        client_id: env.ONE_CLIENT_ID || 'yaonet-ai',
        client_secret: env.ONE_CLIENT_SECRET || '',
        code_verifier: verifier,
      }),
    });
    payload = await res.json().catch(() => null);
    if (!res.ok || !payload || !payload.user) {
      const why = (payload && (payload.error_description || payload.error)) || ('HTTP ' + res.status);
      return oauthFail(request, env, '统一登录被拒绝：' + why, 'token_exchange');
    }
  } catch (e) {
    return oauthFail(request, env, '暂时连不上统一登录服务', 'network');
  }

  const uid = String(payload.user.sub || '');
  const uname = String(payload.user.username || '');
  if (!uid || !uname) return oauthFail(request, env, '统一登录返回的账号信息不完整', 'bad_payload');

  await ensureUserSchema(env);

  let u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
  if (!u) {
    // 第一次用 One 登录：本地建档，额度按默认值，管理员可在后台再调
    const now = Date.now();
    try {
      await env.DB.prepare(
        `INSERT INTO users (id, username, pass_hash, role, status, created_at, month_key, month_tokens, month_requests)
         VALUES (?, ?, 'oauth:one', 'user', 'active', ?, '', 0, 0)`
      ).bind(uid, uname, now).run();
    } catch (e) {
      // 用户名被本地旧账号占了（id 不同）：加后缀避免撞唯一键
      const alt = (uname + '_' + uid.slice(-4)).slice(0, 32);
      await env.DB.prepare(
        `INSERT INTO users (id, username, pass_hash, role, status, created_at, month_key, month_tokens, month_requests)
         VALUES (?, ?, 'oauth:one', 'user', 'active', ?, '', 0, 0)`
      ).bind(uid, alt, now).run();
    }
    u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
  } else if (u.username !== uname) {
    // One 侧改名后同步过来；撞键就保持旧名，不影响登录
    try { await env.DB.prepare('UPDATE users SET username = ? WHERE id = ?').bind(uname, uid).run(); } catch (e) {}
  }

  if (!u) return oauthFail(request, env, '本地账号建立失败', 'provision');
  if (u.status !== 'active') return oauthFail(request, env, '账号已被停用，请联系管理员', 'disabled');

  await env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(Date.now(), uid).run();
  const token = await signToken({ uid: u.id, username: u.username, role: u.role }, env);

  const dest = new URL('/', url.origin);
  dest.searchParams.set('oauth_token', token);
  return new Response(null, {
    status: 302,
    headers: { Location: dest.toString(), 'Set-Cookie': `${ONE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` },
  });
}

async function handleLogin(request, env) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400, request, env); }
  const username = String((body && body.username) || '').trim();
  const password = String((body && body.password) || '');
  if (!username || !password) return json({ error: '请输入用户名和密码' }, 400, request, env);
  await ensureUserSchema(env);

  const u = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  if (!u || !(await verifyPassword(password, u.pass_hash))) {
    return json({ error: '用户名或密码错误' }, 401, request, env);
  }
  if (u.status === 'pending') return json({ error: '账号还在等待管理员审核', code: 'pending' }, 403, request, env);
  if (u.status === 'disabled') return json({ error: '账号已被停用', code: 'disabled' }, 403, request, env);

  await env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(Date.now(), u.id).run();
  const token = await signToken({ uid: u.id, username: u.username, role: u.role }, env);
  return json({ token, username: u.username, role: u.role }, 200, request, env);
}

// 注册：一律进 pending，由管理员批准。同 IP 十分钟内最多 5 次，够挡脚本刷号。
const registerHits = new Map();
async function handleRegister(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const rec = registerHits.get(ip) || { t: now, n: 0 };
  if (now - rec.t > 600000) { rec.t = now; rec.n = 0; }
  if (rec.n >= 5) return json({ error: '提交太频繁，请十分钟后再试' }, 429, request, env);
  rec.n += 1;
  registerHits.set(ip, rec);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400, request, env); }
  const username = String((body && body.username) || '').trim();
  const password = String((body && body.password) || '');
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) {
    return json({ error: '用户名需 3-20 位，只能用字母、数字、下划线、短横线' }, 400, request, env);
  }
  if (password.length < 8) return json({ error: '密码至少 8 位' }, 400, request, env);

  await ensureUserSchema(env);
  const exist = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
  if (exist) return json({ error: '这个用户名已经被占用了' }, 409, request, env);

  // 注册策略由管理员在设置里选：closed=只认邀请码 / approval=自由注册待审批 / open=注册即用
  const mode = await getSetting(env, 'reg_mode', 'approval');
  let invite = null;
  if (mode === 'closed') {
    const code = String((body && body.invite) || '').trim().toUpperCase();
    if (!code) return json({ error: '本站当前只接受邀请码注册', code: 'invite_required' }, 403, request, env);
    const inv = await env.DB.prepare('SELECT * FROM invites WHERE code = ?').bind(code).first();
    if (!inv || inv.used_by) return json({ error: '邀请码无效或已经被用掉了', code: 'invite_invalid' }, 403, request, env);
    if (inv.expires_at && Number(inv.expires_at) < Date.now()) return json({ error: '这个邀请码已经过期', code: 'invite_invalid' }, 403, request, env);
    invite = inv;
  }
  const status = (mode === 'open' || invite) ? 'active' : 'pending';
  const quota = status === 'active' ? Number(env.DEFAULT_USER_QUOTA || DEFAULT_USER_QUOTA) : 0;
  const uid = 'u_' + randHex(8);
  await env.DB.prepare('INSERT INTO users (id, username, pass_hash, role, status, quota_tokens, created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(uid, username, await hashPassword(password), 'user', status, quota, Date.now()).run();
  if (invite) {
    await env.DB.prepare('UPDATE invites SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL')
      .bind(uid, Date.now(), invite.code).run();
  }
  return json({ ok: true, status }, 200, request, env);
}

async function handleMe(request, env, auth) {
  await ensureUserSchema(env);
  const u = await currentUser(env, auth);
  if (!u) return json({ error: 'Unauthorized' }, 401, request, env);
  const mk = monthKey();
  const sameMonth = u.month_key === mk;
  const aiKey = await userOwnAiKey(env, u);
  const ibKey = u.ib_key ? await decryptSecret(env, u.ib_key) : '';
  const isAdmin = u.role === 'admin';
  // 凭据来源：own = 用户自己填的，env = 平台环境变量提供的默认，none = 都没有。
  // 面板必须把这个说清楚，否则管理员明明在跑平台沙箱，页面上却是两个空框。
  const envAi = String(env.AI_API_KEY || '').trim();
  // 模型仍可以走平台默认（平台 key）；沙箱不行，必须每个用户自己填
  const aiSource = aiKey ? 'own' : (envAi ? 'env' : 'none');
  const ibSource = ibKey ? 'own' : 'none';
  return json({
    username: u.username, role: u.role, status: u.status,
    quota: Number(u.quota_tokens || 0),
    quota_requests: Number(u.quota_requests || 0),
    used: sameMonth ? Number(u.month_tokens || 0) : 0,
    requests: sameMonth ? Number(u.month_requests || 0) : 0,
    month: mk,
    byok: !!aiKey,
    ai: {
      has: !!aiKey, tail: tailOf(aiKey), base: u.ai_base || '', model: u.ai_model || '',
      proto: normalizeProto(u.ai_proto || ''),
      env_proto: await platformProto(env),
      source: aiSource,
      // 平台 key 的尾号只给管理员看，普通用户只需要知道“平台有提供”
      env_tail: isAdmin && aiSource === 'env' ? tailOf(envAi) : '',
      env_base: isAdmin && aiSource === 'env' ? String(env.AI_BASE_URL || '') : '',
      env_model: isAdmin && aiSource === 'env' ? String(env.AI_MODEL || '') : '',
    },
    ib: {
      has: !!ibKey, tail: tailOf(ibKey), machine: u.ib_machine || '',
      source: ibSource,
    },
    // 库容量是运营方的资源信息，只给管理员看
    storage: isAdmin ? await storageBrief(env) : undefined,
  }, 200, request, env);
}

// 用户自助填写自己的密钥：填了就用他的，不占平台额度；清空就回到平台额度
async function handleUpdateKeys(request, env, auth) {
  await ensureUserSchema(env);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400, request, env); }

  const sets = [];
  const vals = [];
  if (body.clear_ai === true) { sets.push("ai_key = ''"); }
  else if (typeof body.ai_key === 'string' && body.ai_key.trim()) {
    sets.push('ai_key = ?'); vals.push(await encryptSecret(env, body.ai_key));
  }
  if (typeof body.ai_base === 'string') { sets.push('ai_base = ?'); vals.push(body.ai_base.trim()); }
  if (typeof body.ai_model === 'string') { sets.push('ai_model = ?'); vals.push(body.ai_model.trim()); }
  if (typeof body.ai_proto === 'string') { sets.push('ai_proto = ?'); vals.push(normalizeProto(body.ai_proto)); }

  if (body.clear_ib === true) { sets.push("ib_key = ''", "ib_machine = ''"); }
  else {
    if (typeof body.ib_key === 'string' && body.ib_key.trim()) { sets.push('ib_key = ?'); vals.push(await encryptSecret(env, body.ib_key)); }
    if (typeof body.ib_machine === 'string') { sets.push('ib_machine = ?'); vals.push(body.ib_machine.trim()); }
  }
  if (!sets.length) return json({ error: '没有要保存的内容' }, 400, request, env);
  vals.push(auth.uid);
  await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run();
  return json({ ok: true }, 200, request, env);
}

/* ---- 管理员 ---- */
async function requireAdmin(request, env, handler) {
  return withAuth(request, env, async (req, e, a) => {
    await ensureUserSchema(e);
    const u = await e.DB.prepare('SELECT role, status FROM users WHERE id = ?').bind(a.uid).first();
    if (!u || u.role !== 'admin' || u.status !== 'active') return json({ error: '需要管理员权限' }, 403, req, e);
    return handler(req, e, a);
  });
}

async function handleAdminUsers(request, env, auth) {
  const { results } = await env.DB.prepare(
    `SELECT id, username, role, status, quota_tokens, quota_requests, created_at, last_login,
            month_key, month_tokens, month_requests, ai_key, ib_key, ib_machine
       FROM users ORDER BY
         CASE status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
         created_at DESC LIMIT 200`
  ).all();
  const mk = monthKey();
  const users = (results || []).map((u) => ({
    id: u.id, username: u.username, role: u.role, status: u.status,
    quota: Number(u.quota_tokens || 0),
    quota_requests: Number(u.quota_requests || 0),
    used: u.month_key === mk ? Number(u.month_tokens || 0) : 0,
    requests: u.month_key === mk ? Number(u.month_requests || 0) : 0,
    created_at: u.created_at || 0, last_login: u.last_login || 0,
    byok: !!u.ai_key, own_box: !!u.ib_key,
  }));
  return json({ users, month: mk, me: auth.uid }, 200, request, env);
}

async function handleAdminUserUpdate(request, env, auth) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400, request, env); }
  const id = String((body && body.id) || '');
  if (!id) return json({ error: '缺少 id' }, 400, request, env);
  const target = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(id).first();
  if (!target) return json({ error: '用户不存在' }, 404, request, env);

  const sets = [];
  const vals = [];
  if (body.status != null) {
    const st = String(body.status);
    if (!['pending', 'active', 'disabled'].includes(st)) return json({ error: 'status 只能是 pending/active/disabled' }, 400, request, env);
    if (id === auth.uid && st !== 'active') return json({ error: '不能停用自己' }, 400, request, env);
    sets.push('status = ?'); vals.push(st);
  }
  if (body.role != null) {
    const role = String(body.role);
    if (!['admin', 'user'].includes(role)) return json({ error: 'role 只能是 admin/user' }, 400, request, env);
    if (id === auth.uid && role !== 'admin') return json({ error: '不能降级自己' }, 400, request, env);
    sets.push('role = ?'); vals.push(role);
  }
  if (body.quota_tokens != null) {
    const q = Number(body.quota_tokens);
    if (!Number.isFinite(q) || q < -1) return json({ error: 'quota_tokens 必须是 ≥-1 的数字（-1 = 不限）' }, 400, request, env);
    sets.push('quota_tokens = ?'); vals.push(Math.round(q));
  }
  if (body.quota_requests != null) {
    const q = Number(body.quota_requests);
    if (!Number.isFinite(q) || q < 0) return json({ error: 'quota_requests 必须是 ≥0 的数字（0 = 不限）' }, 400, request, env);
    sets.push('quota_requests = ?'); vals.push(Math.round(q));
  }
  if (body.reset_usage === true) { sets.push('month_tokens = 0', 'month_requests = 0'); }
  if (!sets.length) return json({ error: '没有要改的字段' }, 400, request, env);

  vals.push(id);
  await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run();
  return json({ ok: true }, 200, request, env);
}

/* ---- 站点设置与邀请码 ---- */
// 前端登录页要据此决定显不显示"注册"按钮和邀请码输入框，所以是公开接口
async function handleSiteInfo(request, env) {
  const mode = await getSetting(env, 'reg_mode', 'approval');
  return json({ reg_mode: mode }, 200, request, env);
}

async function handleAdminSettings(request, env) {
  const mode = await getSetting(env, 'reg_mode', 'approval');
  const defaultQuota = Number(await getSetting(env, 'default_quota', '0')) || 0;
  const pending = Number((await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE status = 'pending'").first() || {}).n || 0);
  const proto = await platformProto(env);
  return json({ reg_mode: mode, default_quota: defaultQuota, modes: REG_MODES, pending, platform_ai_proto: proto, proto_source: (await getSetting(env, 'platform_ai_proto', '')) ? 'db' : 'env' }, 200, request, env);
}

async function handleAdminSettingsUpdate(request, env) {
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400, request, env); }
  if (body.reg_mode != null) {
    const mode = String(body.reg_mode);
    if (!REG_MODES.includes(mode)) return json({ error: 'reg_mode 只能是 closed / approval / open' }, 400, request, env);
    await setSetting(env, 'reg_mode', mode);
  }
  if (body.default_quota != null) {
    const q = Number(body.default_quota);
    if (!Number.isFinite(q) || q < 0) return json({ error: 'default_quota 必须是 ≥0 的数字' }, 400, request, env);
    await setSetting(env, 'default_quota', String(Math.round(q)));
  }
  if (body.platform_ai_proto != null) {
    const v = String(body.platform_ai_proto);
    if (!['openai', 'anthropic'].includes(String(v).trim().toLowerCase())) return json({ error: 'platform_ai_proto 只能是 openai 或 anthropic' }, 400, request, env);
    await setSetting(env, 'platform_ai_proto', normalizeProto(v));
  }
  return json({ ok: true }, 200, request, env);
}

async function handleAdminInvites(request, env) {
  const { results } = await env.DB.prepare('SELECT code, created_by, created_at, used_by, used_at, expires_at, note FROM invites ORDER BY created_at DESC LIMIT 200').all();
  return json({ invites: results || [] }, 200, request, env);
}

async function handleAdminInviteCreate(request, env, auth) {
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const count = Math.max(1, Math.min(20, Number(body.count) || 1));
  const days = Math.max(0, Math.min(365, Number(body.days) || 0));
  const note = String(body.note || '').slice(0, 60);
  const now = Date.now();
  const expiresAt = days > 0 ? now + days * 86400000 : null;
  const codes = [];
  for (let i = 0; i < count; i++) {
    const code = 'Y' + randHex(4).toUpperCase();
    await env.DB.prepare('INSERT INTO invites (code, created_by, created_at, expires_at, note) VALUES (?,?,?,?,?)')
      .bind(code, auth.uid, now, expiresAt, note).run();
    codes.push(code);
  }
  return json({ codes }, 200, request, env);
}

async function handleAdminInviteDelete(request, env) {
  const code = String(new URL(request.url).pathname.split('/').pop() || '').toUpperCase();
  if (!code) return json({ error: '缺少邀请码' }, 400, request, env);
  await env.DB.prepare('DELETE FROM invites WHERE code = ? AND used_by IS NULL').bind(code).run();
  return json({ ok: true }, 200, request, env);
}

// 调试用：用固定口令直接拉起一次 Agent 运行（不需要登录密码），用于验证续跑等机制。
async function handleDiagAgent(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const prompt = String((body && body.prompt) || '').trim();
  if (!prompt) return json({ error: 'prompt required' }, 400, request, env);
  if (!env.AGENT_WORKFLOW) return json({ error: 'workflow missing' }, 503, request, env);
  const sessionId = String((body && body.session_id) || '') || ('s_diag_' + crypto.randomUUID().slice(0, 8));
  const now = Date.now();
  await env.DB.prepare('INSERT OR IGNORE INTO sessions (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .bind(sessionId, prompt.slice(0, 30), now, now).run();
  await insertMessage(env, sessionId, 'user', prompt, null);
  const messages = [{ role: 'system', content: AGENT_SYSTEM_PROMPT + '\n\n' + buildToolCatalog(resolveActiveTools(true, true)) }, { role: 'user', content: prompt }];
  const runId = crypto.randomUUID();
  const diagOwner = await createWorkflowRun(env, runId, sessionId, {
    v: 1, runId, sessionId, model: env.AI_MODEL, searchEnabled: false, agentMode: true,
    messages, acc: '', rAcc: '', tCalls: [], timeline: [],
  });
  const __wfDiag = await env.AGENT_WORKFLOW.create({ params: { runId, owner: diagOwner } });
  await wfRemember(env, runId, __wfDiag);
  return json({ runId, sessionId }, 200, request, env);
}

// 调试用：读某个会话最后一条助手回复（验证任务是否真做完）。
async function handleDiagPrompt(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const tags = (AGENT_SYSTEM_PROMPT.match(/【[^】]{2,20}】/g) || []).slice(0, 10);
  return json({
    len: AGENT_SYSTEM_PROMPT.length,
    guard_len: AGENT_RUNTIME_GUARD_START.length,
    head: AGENT_SYSTEM_PROMPT.slice(0, 60),
    tags,
    routes: AGENT_SYSTEM_PROMPT.includes('先判类型，再选通道'),
    has_forced_see: AGENT_SYSTEM_PROMPT.includes('第一个动作必须是 computer{action:"see"}'),
  }, 200, request, env);
}

async function handleDiagLast(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const sid = new URL(request.url).searchParams.get('session') || '';
  if (!sid) return json({ error: 'session required' }, 400, request, env);
  const role = (new URL(request.url).searchParams.get('role') || 'assistant').replace(/[^a-z]/g, '') || 'assistant';
  const row = await env.DB.prepare('SELECT content, created_at, tool_calls, agent_mode FROM messages WHERE session_id = ? AND role = ? ORDER BY created_at DESC LIMIT 1').bind(sid, role).first();
  // 顺带吐出 timeline 的类型序列，用来确认「正文段 / 思考段 / 工具」的落库顺序
  let timeline = [];
  try {
    const p = JSON.parse((row && row.tool_calls) || '[]');
    if (p && !Array.isArray(p) && Array.isArray(p.timeline)) {
      timeline = p.timeline.map((x) => ({ t: x.type, n: x.name || '', len: String(x.text || '').length }));
    }
  } catch (e) {}
  return json({ content: (row && row.content) || '', at: (row && row.created_at) || 0, agent_mode: !!(row && row.agent_mode), timeline }, 200, request, env);
}

// 调试用：最近落库的消息（只给长度和时间，不吐正文），用来确认“到底有没有写进去”。


// 只允许删诊断会话（s_diag_ 前缀）：测试数据自己收拾，绝不给运维接口删真实会话的能力。
async function handleDiagDropSession(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const sid = String((body && body.session_id) || '');
  if (!sid.startsWith('s_diag_')) return json({ error: 'only diag sessions can be dropped' }, 400, request, env);
  const before = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size_bytes),0) AS bytes FROM messages WHERE session_id = ?').bind(sid).first();
  await env.DB.prepare('DELETE FROM messages WHERE session_id = ?').bind(sid).run();
  await env.DB.prepare('UPDATE storage_stats SET total_bytes = MAX(0, total_bytes - ?) WHERE id = 1').bind(Number(before && before.bytes) || 0).run();
  try { await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sid).run(); } catch (e) {}
  try { await env.DB.prepare('DELETE FROM agent_events WHERE run_id IN (SELECT id FROM agent_runs WHERE session_id = ?)').bind(sid).run(); } catch (e) {}
  try { await env.DB.prepare('DELETE FROM agent_runs WHERE session_id = ?').bind(sid).run(); } catch (e) {}
  return json({ dropped: before }, 200, request, env);
}

async function handleDiagRuns(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const u = new URL(request.url);
  const sid = u.searchParams.get('session') || '';
  const limit = Math.min(30, Number(u.searchParams.get('limit') || 8) || 8);
  await ensureAgentRunTable(env);
  const sql = sid
    ? 'SELECT id, session_id, status, created_at, updated_at, owner, message_id FROM agent_runs WHERE session_id = ? ORDER BY updated_at DESC LIMIT ?'
    : 'SELECT id, session_id, status, created_at, updated_at, owner, message_id FROM agent_runs ORDER BY updated_at DESC LIMIT ?';
  const stmt = env.DB.prepare(sql);
  const { results } = sid ? await stmt.bind(sid, limit).all() : await stmt.bind(limit).all();
  const last = await env.DB.prepare("SELECT id, role, created_at FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT 1")
    .bind(sid).first().catch(() => null);
  return json({ rows: results || [], last_message: sid ? last : null, now: Date.now() }, 200, request, env);
}

async function handleDiagRecent(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const u = new URL(request.url);
  const limit = Math.min(50, Number(u.searchParams.get('limit') || 15) || 15);
  const sid = u.searchParams.get('session') || '';
  const sql = sid
    ? 'SELECT id, session_id, role, length(content) AS len, length(coalesce(tool_calls,\'\')) AS blocks_len, created_at, agent_mode FROM messages WHERE session_id = ? ORDER BY created_at DESC LIMIT ?'
    : 'SELECT id, session_id, role, length(content) AS len, length(coalesce(tool_calls,\'\')) AS blocks_len, created_at, agent_mode FROM messages ORDER BY created_at DESC LIMIT ?';
  const stmt = env.DB.prepare(sql);
  const { results } = sid ? await stmt.bind(sid, limit).all() : await stmt.bind(limit).all();
  return json({ rows: results || [] }, 200, request, env);
}

async function handleDiagCount(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const sid = new URL(request.url).searchParams.get('session') || '';
  const row = sid
    ? await env.DB.prepare('SELECT COUNT(*) AS n, MIN(created_at) AS a, MAX(created_at) AS b FROM messages WHERE session_id = ?').bind(sid).first()
    : await env.DB.prepare('SELECT COUNT(*) AS n, MIN(created_at) AS a, MAX(created_at) AS b FROM messages').first();
  return json({ session: sid || '*', n: (row && row.n) || 0, first: (row && row.a) || 0, last: (row && row.b) || 0 }, 200, request, env);
}

// 调试用：按顺序吐出一次运行的工具轨迹，用来抓死循环。
async function handleDiagSeq(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const u = new URL(request.url);
  const runId = u.searchParams.get('run') || '';
  if (!runId) return json({ error: 'run required' }, 400, request, env);
  const limit = Math.min(300, Number(u.searchParams.get('limit') || 120) || 120);
  const { results } = await env.DB.prepare('SELECT seq, data FROM agent_events WHERE run_id = ? ORDER BY seq ASC LIMIT ?').bind(runId, limit).all();
  const out = [];
  for (const row of (results || [])) {
    let d = null;
    try { d = JSON.parse(row.data); } catch (e) { continue; }
    if (d.tool) { out.push({ s: row.seq, t: 'call', n: d.tool, a: (d.args && (d.args.action || '')) || '', x: (d.args && d.args.x), y: (d.args && d.args.y), k: (d.args && d.args.keys) || '', txt: String((d.args && (d.args.text || d.args.command || d.args.query)) || '').slice(0, 60) }); }
    else if (d.toolDone) { out.push({ s: row.seq, t: 'done', n: d.toolDone, a: d.action || '', r: String(d.result || '').slice(0, 80) }); }
    else if (d.yield) { out.push({ s: row.seq, t: 'yield' }); }
    else if (d.invocation) { out.push({ s: row.seq, t: 'invocation' }); }
  }
  return json({ run: runId, seq: out }, 200, request, env);
}

// 只读诊断：看最近几次运行的工具调用分布，判断有没有“动作后重复截图”。
async function handleDiagTools(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const limit = Math.min(10, Math.max(1, Number(new URL(request.url).searchParams.get('limit') || 3) || 3));
  const runs = await env.DB.prepare('SELECT id, session_id, status, created_at FROM agent_runs ORDER BY created_at DESC LIMIT ?').bind(limit).all();
  const out = [];
  for (const r of (runs.results || [])) {
    const ev = await env.DB.prepare('SELECT seq, data FROM agent_events WHERE run_id = ? ORDER BY seq').bind(r.id).all();
    const seq = [];
    let yields = 0;
    let invocations = 0;
    for (const row of (ev.results || [])) {
      let d = null;
      try { d = JSON.parse(row.data); } catch (e) { continue; }
      if (!d) continue;
      if (d.yield) { yields++; continue; }
      if (d.invocation) { invocations++; continue; }
      if (!d.toolDone) continue;
      let key = String(d.toolDone || '');
      if (d.action) key += ':' + String(d.action);
      seq.push(key);
    }
    const counts = {};
    for (const k of seq) counts[k] = (counts[k] || 0) + 1;
    const isShot = (k) => k === 'computer:see' || k === 'computer:screenshot' || k === 'computer';
    let dupShot = 0;
    for (let i = 1; i < seq.length; i++) {
      if (isShot(seq[i]) && !isShot(seq[i - 1])) dupShot++;
    }
    out.push({ run: r.id, session: r.session_id, status: r.status, at: r.created_at,
               tools: seq.length, segments: yields + 1, yields, invocations, counts, shot_after_action: dupShot });
  }
  return json({ runs: out }, 200, request, env);
}
function handleModels(request, env) {
  const list = String(env.AVAILABLE_MODELS || env.AI_MODEL || '').split(',').map((s) => s.trim()).filter(Boolean);
  return json({ models: list, default: env.AI_MODEL || list[0] || '' }, 200, request, env);
}
async function handleGetSessions(request, env, auth) {
  await ensureUserSchema(env);
  const { results } = await env.DB.prepare('SELECT id, title, created_at, updated_at FROM sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100').bind(auth.uid).all();
  return json({ sessions: results || [] }, 200, request, env);
}
// 每人最多留 MAX_SESSIONS_PER_USER 条会话，超了按“最久没新消息”淘汰，防止一个人把库占满
async function enforceSessionLimit(env, uid, keepId) {
  try {
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').bind(uid).first();
    const n = Number((c && c.n) || 0);
    if (n <= MAX_SESSIONS_PER_USER) return;
    const { results } = await env.DB.prepare(
      `SELECT s.id AS id, COALESCE(MAX(m.created_at), s.updated_at) AS last
         FROM sessions s LEFT JOIN messages m ON m.session_id = s.id
        WHERE s.user_id = ? AND s.id <> ? GROUP BY s.id ORDER BY last ASC LIMIT ?`
    ).bind(uid, keepId || '', n - MAX_SESSIONS_PER_USER).all();
    for (const r of results || []) await dropSessionData(env, r.id);
    await syncStorageStat(env);
  } catch (e) { console.log('[storage] session limit failed:', String((e && e.name) || 'Error')); }
}

let lastBriefSyncAt = 0;
async function storageBrief(env) {
  // 账户面板和管理面板必须读同一个数。两处都以 storage_stats 为准，
  // 这里最多每 2 分钟做一次真实 SUM（含 agent_events），避免每次打开面板都扫全表。
  const now = Date.now();
  if (now - lastBriefSyncAt > 2 * 60 * 1000) {
    lastBriefSyncAt = now;
    await syncStorageStat(env);
  }
  try {
    const row = await env.DB.prepare('SELECT total_bytes, event_bytes FROM storage_stats WHERE id = 1').first();
    const used = Number((row && row.total_bytes) || 0) + Number((row && row.event_bytes) || 0);
    return { used, cap: STORAGE_CAP };
  } catch (e) {
    try {
      const r2 = await env.DB.prepare('SELECT total_bytes FROM storage_stats WHERE id = 1').first();
      return { used: Number((r2 && r2.total_bytes) || 0), cap: STORAGE_CAP };
    } catch (e2) { return { used: 0, cap: STORAGE_CAP }; }
  }
}

async function handleAdminStorage(request, env) {
  await syncStorageStat(env);
  lastBriefSyncAt = Date.now();
  const st = await dbStats(env);
  return json(st, 200, request, env);
}

async function handleAdminStorageEvents(request, env) {
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const hours = Math.max(0, Math.min(720, Number((body && body.hours) || 24)));
  const before = await dbStats(env);
  let removed = 0;
  try {
    const r = await env.DB.prepare('DELETE FROM agent_events WHERE created_at < ?')
      .bind(Date.now() - hours * 60 * 60 * 1000).run();
    removed = (r && r.meta && r.meta.changes) || 0;
  } catch (e) {}
  await syncStorageStat(env);
  return json({ removed, before, after: await dbStats(env) }, 200, request, env);
}

async function handleAdminStoragePrune(request, env) {
  const before = await dbStats(env);
  await purgeIfNeeded(env, true);
  const after = await dbStats(env);
  return json({ before, after }, 200, request, env);
}

async function handleDiagTrimImages(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const before = await dbStats(env);
  let trimmed = 0;
  try {
    const { results } = await env.DB.prepare(`SELECT run_id, seq, CASE WHEN json_extract(data,'$.image') IS NOT NULL THEN 'img' ELSE 'text' END AS kind
        FROM agent_events WHERE json_extract(data,'$.image.data') IS NOT NULL OR data LIKE '%base64,%'`).all();
    const rows = results || [];
    for (let i = 0; i < rows.length; i += 40) {
      const chunk = rows.slice(i, i + 40);
      const stmts = chunk.map((r) => (r.kind === 'img'
        ? env.DB.prepare(`UPDATE agent_events SET data = '{"image":{"dropped":true}}' WHERE run_id = ? AND seq = ?`).bind(r.run_id, r.seq)
        : env.DB.prepare(`UPDATE agent_events SET data = json_set(data, '$.result', '（图片数据不保存）') WHERE run_id = ? AND seq = ?`).bind(r.run_id, r.seq)));
      if (stmts.length) { await env.DB.batch(stmts); trimmed += stmts.length; }
    }
  } catch (e) { return json({ error: String((e && e.message) || e), trimmed }, 500, request, env); }
  await syncStorageStat(env);
  return json({ trimmed, before, after: await dbStats(env) }, 200, request, env);
}

async function handleDiagEvents(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  const kinds = ['delta', 'reasoning', 'image', 'toolDone', 'tool', 'ping', 'status', 'done', 'invocation', 'yield', 'error', 'durableWait', 'durableWaitDone'];
  const parts = kinds.map((k) => `COALESCE(SUM(CASE WHEN json_extract(data,'$.${k}') IS NOT NULL THEN LENGTH(data) ELSE 0 END),0) AS b_${k}, SUM(CASE WHEN json_extract(data,'$.${k}') IS NOT NULL THEN 1 ELSE 0 END) AS n_${k}`);
  let row = null;
  try {
    row = await env.DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)),0) AS bytes, ${parts.join(', ')} FROM agent_events`).first();
  } catch (e) { return json({ error: String((e && e.message) || e) }, 500, request, env); }
  const byKind = kinds.map((k) => ({ kind: k, bytes: Number(row['b_' + k] || 0), n: Number(row['n_' + k] || 0) }))
    .filter((x) => x.n > 0).sort((a, b) => b.bytes - a.bytes);
  let top = [];
  try {
    const t = await env.DB.prepare("SELECT run_id, seq, LENGTH(data) AS len, substr(data,1,120) AS head FROM agent_events ORDER BY len DESC LIMIT 8").all();
    top = (t.results || []).map((x) => ({ run: x.run_id, seq: x.seq, len: x.len, head: String(x.head || '').replace(/\s+/g, ' ') }));
  } catch (e) {}
  return json({ total: { n: Number(row.n || 0), bytes: Number(row.bytes || 0) }, by_kind: byKind, top }, 200, request, env);
}

async function handleDiagDb(request, env) {
  const token = request.headers.get('x-diag-token') || '';
  if (!env.DIAG_TOKEN || token !== env.DIAG_TOKEN) return json({ error: 'forbidden' }, 403, request, env);
  return json(await dbStats(env), 200, request, env);
}

async function handleCreateSession(request, env, auth) {
  await ensureUserSchema(env);
  const id = 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (id, title, created_at, updated_at, user_id) VALUES (?, ?, ?, ?, ?)').bind(id, '新对话', now, now, auth.uid).run();
  await enforceSessionLimit(env, auth.uid, id);
  return json({ id, title: '新对话', created_at: now, updated_at: now }, 200, request, env);
}
async function handleDeleteSession(request, env, auth) {
  await ensureUserSchema(env);
  const url = new URL(request.url);
  const id = url.pathname.split('/').pop();
  if (!id) return json({ error: '缺少 ID' }, 400, request, env);
  if (!(await assertSessionOwner(env, id, auth.uid))) return json({ error: '无权操作这个会话' }, 403, request, env);
  await dropSessionData(env, id);
  await syncStorageStat(env);
  return json({ ok: true }, 200, request, env);
}
async function handleGetMessages(request, env, auth) {
  await ensureUserSchema(env);
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session_id');
  if (!sessionId) return json({ error: '缺少 session_id' }, 400, request, env);
  if (!(await assertSessionOwner(env, sessionId, auth.uid))) return json({ error: '无权查看这个会话' }, 403, request, env);

  await ensureAgentModeColumn(env);
  await ensureQuoteColumns(env);
  // 取“最近 200 条”再按时间正序：原来的 ASC + LIMIT 200 是取最早的 200 条，
  // 长会话一旦超过 200 条，刷新后最新的消息会整段消失（看着像没落库）。
  const { results } = await env.DB.prepare(
    `SELECT * FROM (
       SELECT id, role, content, reasoning_content, tool_calls, image_data, created_at, agent_mode, quote_id, quote_preview
       FROM messages WHERE session_id = ? ORDER BY created_at DESC, id DESC LIMIT 300
     ) ORDER BY created_at ASC, id ASC`
  ).bind(sessionId).all();

  const list = (results || []).map(mapMessageRow);

  return json({ messages: list }, 200, request, env);
}
// 数据库行 → 前端消息对象（两个读取接口共用，避免字段漂移）
function mapMessageRow(m) {
  let parsedTools = [];
  let parsedBlocks = [];
  if (m.tool_calls) {
    try {
      const parsed = JSON.parse(m.tool_calls);
      if (Array.isArray(parsed)) parsedTools = parsed;               // 旧格式：纯工具数组
      else if (parsed && typeof parsed === 'object') {               // 新格式：{tools, timeline}
        parsedTools = Array.isArray(parsed.tools) ? parsed.tools : [];
        parsedBlocks = Array.isArray(parsed.timeline) ? parsed.timeline : [];
      }
    } catch (e) {}
  }
  let images = [];
  if (m.image_data) {
    try {
      const parsed = JSON.parse(m.image_data);
      if (Array.isArray(parsed)) images = parsed;
      else images = [m.image_data];
    } catch (e) { images = [m.image_data]; }
  }
  return {
    id: m.id, role: m.role, content: m.content || '', reasoning: m.reasoning_content || '',
    tool_calls: parsedTools, blocks: Array.isArray(parsedBlocks) ? parsedBlocks : [],
    images: images, agent_mode: !!m.agent_mode, created_at: m.created_at || 0,
    quote_id: m.quote_id || 0, quote_preview: m.quote_preview || '',
  };
}

async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(input)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 一条消息的指纹：把不可变字段拼起来做 sha256。客户端只负责“原样回报上次拿到的 digest”，
// 不自己算，避免两端序列化差异（JSON 空格、字段顺序）导致永远对不上。
async function messageDigest(row) {
  return sha256Hex([
    row.id, row.session_id || '', row.role || '',
    row.content || '', row.reasoning_content || '', row.tool_calls || '', row.created_at || 0,
  ].join('\u0000'));
}

// 同步 / 翻页二合一：
//  - 不带游标：回最近 300 条（全量，客户端重建或增量合并）
//  - after_id + after_digest：校验通过只回新消息，校验不过回全量
//  - before_id：往前翻一页更早的消息（「加载更早」用）
async function handleSyncMessages(request, env, auth) {
  await ensureUserSchema(env);
  const u = new URL(request.url);
  const sid = String(u.searchParams.get('session_id') || '');
  if (!sid) return json({ error: '缺少 session_id' }, 400, request, env);
  if (!(await assertSessionOwner(env, sid, auth && auth.uid))) return json({ error: '无权查看这个会话' }, 403, request, env);
  const afterId = Number(u.searchParams.get('after_id') || 0) || 0;
  const afterDigest = String(u.searchParams.get('after_digest') || '');
  const beforeId = Number(u.searchParams.get('before_id') || 0) || 0;
  let limit = Number(u.searchParams.get('limit') || 0) || 0;
  if (!limit) limit = beforeId > 0 ? 100 : 300;
  limit = Math.max(1, Math.min(300, limit));
  await ensureAgentModeColumn(env);
  await ensureQuoteColumns(env);

  const cols = 'id, role, content, reasoning_content, tool_calls, image_data, created_at, agent_mode, quote_id, quote_preview';
  const total = (await env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE session_id = ?').bind(sid).first() || {}).n || 0;

  // 往前翻页：游标就是当前最老那条的 id，取比它小的最近 limit 条，再按 id 正序返回
  if (beforeId > 0) {
    const r = await env.DB.prepare(`SELECT ${cols} FROM messages WHERE session_id = ? AND id < ? ORDER BY id DESC LIMIT ?`)
      .bind(sid, beforeId, limit).all();
    const rows = (r.results || []).reverse();
    const oldestId = rows.length ? rows[0].id : 0;
    let hasMore = false;
    if (oldestId) {
      hasMore = !!(await env.DB.prepare('SELECT 1 AS x FROM messages WHERE session_id = ? AND id < ? LIMIT 1').bind(sid, oldestId).first());
    }
    return json({ messages: rows.map(mapMessageRow), page: true, full: false, hasMore, oldestId, total }, 200, request, env);
  }

  let rows = [];
  let full = true;
  let reason = 'no_cursor';

  if (afterId > 0 && afterDigest) {
    const anchor = await env.DB.prepare(`SELECT ${cols}, session_id FROM messages WHERE id = ? AND session_id = ?`)
      .bind(afterId, sid).first();
    if (!anchor) {
      reason = 'anchor_missing';
    } else if (await messageDigest(anchor) !== afterDigest) {
      reason = 'digest_mismatch';
    } else {
      full = false;
      reason = '';
      const r = await env.DB.prepare(`SELECT ${cols} FROM messages WHERE session_id = ? AND id > ? ORDER BY id ASC LIMIT ?`)
        .bind(sid, afterId, limit).all();
      rows = r.results || [];
    }
  }

  if (full) {
    const r = await env.DB.prepare(
      `SELECT * FROM (SELECT ${cols} FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT ?) ORDER BY id ASC`
    ).bind(sid, limit).all();
    rows = r.results || [];
  }

  let last = null;
  if (rows.length) {
    const lr = rows[rows.length - 1];
    last = { id: lr.id, digest: await messageDigest({ ...lr, session_id: sid }) };
  } else if (!full && afterId > 0) {
    last = { id: afterId, digest: afterDigest };
  }

  // 还有更早的历史没有下发？（给前端决定要不要显示「加载更早」）
  const oldestId = rows.length ? rows[0].id : 0;
  let hasMore = false;
  if (full && oldestId) {
    hasMore = !!(await env.DB.prepare('SELECT 1 AS x FROM messages WHERE session_id = ? AND id < ? LIMIT 1').bind(sid, oldestId).first());
  }

  return json({ messages: rows.map(mapMessageRow), full, reason, total, last, hasMore, oldestId }, 200, request, env);
}

// agent 模式要和普通模式分开渲染，所以单独一列记：老库第一次插入时补列，已存在就忽略
async function ensureAgentModeColumn(env) {
  if (globalThis.__agentModeCol) return;
  try {
    await env.DB.prepare('ALTER TABLE messages ADD COLUMN agent_mode INTEGER DEFAULT 0').run();
  } catch (e) { /* duplicate column */ }
  globalThis.__agentModeCol = true;
}

// 追问：消息只存“引用哪条(id) + 前 60 字预览”，正文在发请求时按 id 回查，
// 不把整段原文塞进 content（省库、也不会和原消息各存一份导致对不上）。
async function ensureQuoteColumns(env) {
  if (globalThis.__quoteCols) return;
  try { await env.DB.prepare('ALTER TABLE messages ADD COLUMN quote_id INTEGER').run(); } catch (e) { /* duplicate column */ }
  try { await env.DB.prepare('ALTER TABLE messages ADD COLUMN quote_preview TEXT').run(); } catch (e) { /* duplicate column */ }
  globalThis.__quoteCols = true;
}

// 模型偶尔会把“后端怎么分段续跑”写进给用户看的正文（“请稍候，系统将自动进入下一段继续操作”）。
// 这对用户没有任何信息量，属于内部机制泄漏；落库前按句剥掉，前端渲染还有一份同样的兜底。
const INTERNAL_TALK_RE = /((系统|后台|平台|本段|本次运行).{0,16}(下一段|下一轮|切段|续跑|请求上限|子请求|自动进入|自动切换)|(下一段|下一轮).{0,10}(继续|接着|自动)|请稍候.{0,14}(系统|下一段))/;

// ── 结构化诊断日志（脱敏）──────────────────────────────────────────────
// 只输出状态、计数和 8 位短标识，永远不带：正文、思考、工具参数/结果、提示词、
// 文件路径、用户名、UID、IP。run/sid 只是随机 ID 的前缀，用于同一次执行串联。
const LOG_FIELDS = ['stage', 'src', 'run', 'sid', 'round', 'finish', 'tools', 'acc', 'think', 'body', 'fetch', 'ms', 'ok', 'aborted', 'err'];
function logTag(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 8) || '-';
}
function finishLog(fields) {
  try {
    const out = {};
    for (const k of LOG_FIELDS) {
      const v = fields && fields[k];
      if (v === undefined || v === null) continue;
      out[k] = (typeof v === 'number' || typeof v === 'boolean') ? v : String(v).slice(0, 24);
    }
    console.log('[finish] ' + JSON.stringify(out));
  } catch (e) { /* 日志失败不影响主流程 */ }
}

function stripInternalTalk(text) {
  if (!text) return text;
  const kept = String(text).split(/(?<=[。！？!?；;\n])/).filter((s) => !INTERNAL_TALK_RE.test(s));
  return kept.join('').replace(/^[ \t，,、]+/, '');
}
// timeline 里的正文段同样可能是这类句子，一并清掉再序列化
function stripInternalTalkFromTimeline(json) {
  if (!json) return json;
  try {
    const obj = JSON.parse(json);
    if (obj && Array.isArray(obj.timeline)) {
      for (const t of obj.timeline) {
        if (t && t.type === 'text' && typeof t.text === 'string') t.text = stripInternalTalk(t.text);
      }
      return JSON.stringify(obj);
    }
  } catch (e) { /* 结构不认识就原样放回 */ }
  return json;
}

// 同一次执行（run）只允许一条 assistant 消息。
// 靠 messages.run_id 做幂等键：无论哪个 invocation 收尾、收尾几次，都是 UPDATE 同一条。
let runIdColsReady = false;
async function ensureRunIdColumns(env) {
  if (runIdColsReady) return;
  try { await env.DB.prepare('ALTER TABLE messages ADD COLUMN run_id TEXT').run(); } catch (e) {}
  try { await env.DB.prepare('ALTER TABLE agent_runs ADD COLUMN message_id INTEGER').run(); } catch (e) {}
  try { await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_run ON messages (run_id) WHERE run_id IS NOT NULL').run(); } catch (e) {}
  runIdColsReady = true;
}

async function insertAssistantMessage(env, sessionId, content, reasoning, toolCallsJson, agentMode, runId) {
  content = stripInternalTalk(content);
  toolCallsJson = stripInternalTalkFromTimeline(toolCallsJson);
  // 正文、思考、工具全空：也要落一条明确的占位，否则历史里就是一条什么都没有的回复
  let _hasTool = false;
  try { const _t = JSON.parse(toolCallsJson || '[]'); _hasTool = Array.isArray(_t) && _t.length > 0; } catch (e) {}
  if (!String(content || '').trim() && !String(reasoning || '').trim() && !_hasTool) {
    content = '（AI 没有返回任何内容）';
  }
  const size = textBytes(content) + textBytes(reasoning) + textBytes(toolCallsJson);
  const now = Date.now();
  await ensureAgentModeColumn(env);
  await ensureQuoteColumns(env);
  const rid = runId ? String(runId) : '';
  if (rid) await ensureRunIdColumns(env);
  try {
    if (rid) {
      const prev = await env.DB.prepare('SELECT id, size_bytes FROM messages WHERE run_id = ? ORDER BY id ASC LIMIT 1').bind(rid).first();
      if (prev && prev.id) {
        // 同一 run 的第二次收尾：覆盖内容，不动 created_at（否则消息会在列表里跳位）
        const delta = size - Number(prev.size_bytes || 0);
        await env.DB.batch([
          env.DB.prepare('UPDATE messages SET content = ?, reasoning_content = ?, tool_calls = ?, size_bytes = ?, agent_mode = ? WHERE id = ?')
            .bind(content || '', reasoning || '', toolCallsJson || '[]', size, agentMode ? 1 : 0, prev.id),
          env.DB.prepare('UPDATE storage_stats SET total_bytes = total_bytes + ? WHERE id = 1').bind(delta)
        ]);
        try { await env.DB.prepare('UPDATE agent_runs SET message_id = ?, updated_at = ? WHERE id = ?').bind(prev.id, now, rid).run(); } catch (e) {}
        await purgeIfNeeded(env, false, sessionId);
        return prev.id;
      }
    }
    const ins = await env.DB.prepare(`INSERT INTO messages (session_id, role, content, reasoning_content, tool_calls, image_data, created_at, size_bytes, agent_mode, run_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(sessionId, 'assistant', content || '', reasoning || '', toolCallsJson || '[]', null, now, size, agentMode ? 1 : 0, rid || null).run();
    await env.DB.prepare('UPDATE storage_stats SET total_bytes = total_bytes + ? WHERE id = 1').bind(size).run();
    const newId = ins && ins.meta ? ins.meta.last_row_id : 0;
    if (rid && newId) {
      try { await env.DB.prepare('UPDATE agent_runs SET message_id = ?, updated_at = ? WHERE id = ?').bind(newId, now, rid).run(); } catch (e) {}
    }
    await purgeIfNeeded(env, false, sessionId);
    return newId || 0;
  } catch (e) {
    // 老库没跑过迁移、或唯一索引撞车：退回原来的纯插入，绝不能因为幂等把回复弄丢
    console.log('[insert] idempotent path failed err=' + String((e && e.name) || 'Error'));
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO messages (session_id, role, content, reasoning_content, tool_calls, image_data, created_at, size_bytes, agent_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(sessionId, 'assistant', content || '', reasoning || '', toolCallsJson || '[]', null, now, size, agentMode ? 1 : 0),
      env.DB.prepare(`UPDATE storage_stats SET total_bytes = total_bytes + ? WHERE id = 1`).bind(size)
    ]);
    await purgeIfNeeded(env, false, sessionId);
    return 0;
  }
}
async function insertMessage(env, sessionId, role, content, imageDataJson, quoteId, quotePreview) {
  const size = textBytes(content) + (imageDataJson ? textBytes(imageDataJson) : 0) + textBytes(quotePreview || '');
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO messages (session_id, role, content, reasoning_content, tool_calls, image_data, created_at, size_bytes, quote_id, quote_preview) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(sessionId, role, content || '', '', '[]', imageDataJson || null, now, size, quoteId || null, quotePreview || null),
    env.DB.prepare(`UPDATE storage_stats SET total_bytes = total_bytes + ? WHERE id = 1`).bind(size)
  ]);
  await purgeIfNeeded(env, false, sessionId);
}
// 真实占用：messages 之外，agent_events 才是隐形大头（一次长任务几十上百行 JSON）
async function dbStats(env) {
  let msg = { n: 0, b: 0 };
  let evt = { n: 0, b: 0 };
  let ses = { n: 0 };
  try { msg = (await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size_bytes),0) AS b FROM messages').first()) || msg; } catch (e) {}
  try { evt = (await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(data)),0) AS b FROM agent_events').first()) || evt; } catch (e) {}
  try { ses = (await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()) || ses; } catch (e) {}
  const messageBytes = Number(msg.b || 0);
  const eventBytes = Number(evt.b || 0);
  return {
    bytes: messageBytes + eventBytes,
    message_bytes: messageBytes,
    event_bytes: eventBytes,
    messages: Number(msg.n || 0),
    events: Number(evt.n || 0),
    sessions: Number(ses.n || 0),
    cap: STORAGE_CAP, target: STORAGE_TARGET,
  };
}

// 删掉一整条会话连同它的运行记录与事件流。返回释放的字节（估算）。
async function dropSessionData(env, sessionId) {
  if (!sessionId) return 0;
  let freed = 0;
  try {
    const m = await env.DB.prepare('SELECT COALESCE(SUM(size_bytes),0) AS b FROM messages WHERE session_id = ?').bind(sessionId).first();
    freed += Number((m && m.b) || 0);
  } catch (e) {}
  try {
    const ev = await env.DB.prepare('SELECT COALESCE(SUM(LENGTH(data)),0) AS b FROM agent_events WHERE run_id IN (SELECT id FROM agent_runs WHERE session_id = ?)').bind(sessionId).first();
    freed += Number((ev && ev.b) || 0);
  } catch (e) {}
  try { await env.DB.prepare('DELETE FROM agent_events WHERE run_id IN (SELECT id FROM agent_runs WHERE session_id = ?)').bind(sessionId).run(); } catch (e) {}
  try { await env.DB.prepare('DELETE FROM agent_runs WHERE session_id = ?').bind(sessionId).run(); } catch (e) {}
  try {
    const sh = await env.DB.prepare("SELECT COALESCE(SUM(LENGTH(text) + LENGTH(COALESCE(message_ids,''))),0) AS b FROM shares WHERE session_id = ?").bind(sessionId).first();
    freed += Number((sh && sh.b) || 0);
  } catch (e) {}
  try { await env.DB.prepare('DELETE FROM shares WHERE session_id = ?').bind(sessionId).run(); } catch (e) {}
  try { await env.DB.prepare('DELETE FROM messages WHERE session_id = ?').bind(sessionId).run(); } catch (e) {}
  try { await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run(); } catch (e) {}
  return freed;
}

async function syncStorageStat(env) {
  try {
    await env.DB.prepare(`UPDATE storage_stats SET
        total_bytes = (SELECT COALESCE(SUM(size_bytes),0) FROM messages),
        event_bytes = (SELECT COALESCE(SUM(LENGTH(data)),0) FROM agent_events)
      WHERE id = 1`).run();
    return;
  } catch (e) {}
  try {
    await env.DB.prepare('UPDATE storage_stats SET total_bytes = (SELECT COALESCE(SUM(size_bytes),0) FROM messages) WHERE id = 1').run();
  } catch (e) {}
}

// 按“最久没有新消息的会话”整条淘汰，而不是抽掉中间某条消息——
// 单条裁剪会把会话拦腰截断：用户点开看到的是没头没尾的回答，模型也失去上下文。
// —— 截图中转：不写 D1、不写 DO、不写 KV ——
// 图片只活在「Worker 进程内存 + 边缘缓存」里，1 小时自动过期。
// 取完不删：刷新、重连、重放同一条事件都还能再看到这张图；
// 跨机房 / 实例重启就拿不到，前端直接显示占位——能传就传，不能传当没有。
const SHOT_TTL_MS = 60 * 60 * 1000;
const SHOT_MAX = 1600000;
const SHOT_CACHE_BASE = 'https://shot.yaonet.internal/';
const shotMem = new Map();   // isolate 内存，最快的一档

function shotKey(id) { return new Request(SHOT_CACHE_BASE + id); }

async function putShot(env, runId, mime, data, bytes, width, height) {
  const s = String(data || '');
  if (!s || s.length > SHOT_MAX) return '';
  try {
    const id = 'sh_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const body = JSON.stringify({
      id, mime: mime || 'image/png', data: s,
      bytes: Number(bytes) || s.length, width: Number(width) || 0, height: Number(height) || 0, at: Date.now(),
    });
    shotMem.set(id, body);
    // 内存只是热层：留最近 20 张，再多了丢最旧的（真正的副本在边缘缓存里）
    while (shotMem.size > 20) shotMem.delete(shotMem.keys().next().value);
    try {
      await caches.default.put(shotKey(id), new Response(body, {
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'max-age=3600' },
      }));
    } catch (e) { /* 缓存不可用就只靠内存 */ }
    return id;
  } catch (e) {
    console.log('[shot] put failed:', String((e && e.name) || 'Error'));
    return '';
  }
}

async function takeShot(env, id) {
  const mem = shotMem.get(id);
  if (mem) {
    try { return JSON.parse(mem); } catch (e) {}
  }
  try {
    const r = await caches.default.match(shotKey(id));
    if (!r) return null;
    const text = await r.text();
    const row = JSON.parse(text);
    if (Number(row.at) && Date.now() - Number(row.at) > SHOT_TTL_MS) return null;
    shotMem.set(id, text);
    while (shotMem.size > 20) shotMem.delete(shotMem.keys().next().value);
    return row;
  } catch (e) { return null; }
}

// 桌面直播链接：InstaBox 官方 streamUrl 能力（POST /v1/machines/{id}/desktop/stream）。
// 链接本身就是「此刻的桌面」，浏览器直接 iframe 看，服务端不存任何像素。
const desktopLinkCache = new Map();   // uid|machine -> { url, expiresAt, cachedAt }
async function handleAgentDesktop(request, env, auth) {
  const url = new URL(request.url);
  const sid = String(url.searchParams.get('session_id') || '');
  if (!sid) return json({ error: 'missing session_id' }, 400, request, env);
  await ensureUserSchema(env);
  if (!(await assertSessionOwner(env, sid, auth && auth.uid))) return json({ error: '无权查看' }, 403, request, env);
  let me = null;
  try {
    me = await env.DB.prepare('SELECT ib_key, ib_machine FROM users WHERE id = ?').bind(auth.uid).first();
  } catch (e) { me = null; }
  if (!me || !me.ib_key) return json({ error: '还没有配置你自己的 InstaBox，去「账户」里填 Key 和机器 ID' }, 400, request, env);
  let apiKey = '';
  try { apiKey = await decryptSecret(env, me.ib_key); } catch (e) { return json({ error: 'InstaBox Key 解密失败，请重新保存一次' }, 400, request, env); }
  const machine = String(me.ib_machine || '').trim();
  if (!machine) return json({ error: '没填机器 ID，去「账户」里补一下' }, 400, request, env);

  // 60 秒内复用同一个链接：反复点「看桌面」不该把 VNC 会话堆到 8 个上限
  const ck = auth.uid + '|' + machine;
  const hit = desktopLinkCache.get(ck);
  if (hit && Date.now() - hit.cachedAt < 60000 && Date.parse(hit.expiresAt) - Date.now() > 30000) {
    return json({ url: hit.url, expiresAt: hit.expiresAt, cached: true }, 200, request, env);
  }
  const ttlSeconds = Math.max(60, Math.min(900, Number(url.searchParams.get('ttl') || 300)));
  let res;
  try {
    res = await fetch(`https://api.instabox.sh/v1/machines/${encodeURIComponent(machine)}/desktop/stream`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewOnly: true, ttlSeconds }),
    });
  } catch (e) {
    return json({ error: '连不上 InstaBox：' + ((e && e.message) || e) }, 502, request, env);
  }
  const text = await res.text();
  let j = null;
  try { j = JSON.parse(text); } catch (e) {}
  if (!res.ok) {
    const code = (j && j.error && j.error.code) || '';
    const hint = code === 'permission_denied'
      ? '这个链接只能用「个人 Key」生成（工作区 Key 不行），且需要 machines:write 权限。'
      : (code === 'not_running' || code === 'machine_not_running' ? '机器没在运行，先启动它。' : '');
    const why = String((j && j.error && j.error.message) || text || '').replace(/\s+/g, ' ').slice(0, 120);
    return json({ error: '生成桌面链接失败（' + res.status + '）：' + why + (hint ? '\n' + hint : '') }, 502, request, env);
  }
  const link = (j && (j.url || (j.data && j.data.url))) || '';
  const expiresAt = (j && (j.expiresAt || (j.data && j.data.expiresAt))) || new Date(Date.now() + ttlSeconds * 1000).toISOString();
  if (!link) return json({ error: 'InstaBox 没返回链接：' + text.slice(0, 160) }, 502, request, env);
  desktopLinkCache.set(ck, { url: link, expiresAt, cachedAt: Date.now() });
  while (desktopLinkCache.size > 50) desktopLinkCache.delete(desktopLinkCache.keys().next().value);
  return json({ url: link, expiresAt }, 200, request, env);
}

async function handleAgentShot(request, env, auth) {
  const id = String(new URL(request.url).searchParams.get('id') || '');
  if (!id.startsWith('sh_')) return json({ error: 'missing id' }, 400, request, env);
  const row = await takeShot(env, id);
  if (!row) return json({ error: 'expired' }, 404, request, env);
  return json({ mime: row.mime, data: row.data, bytes: row.bytes, width: row.width, height: row.height }, 200, request, env);
}

let lastEventAgeAt = 0;
async function pruneOldEvents(env, retentionMs) {
  const now = Date.now();
  if (now - lastEventAgeAt < 10 * 60 * 1000) return 0;
  lastEventAgeAt = now;
  try {
    let n = 0;
    // 1) 已经跑完的 run，事件只等前端把尾巴收完，10 分钟后就没必要留
    try {
      const d = await env.DB.prepare(`DELETE FROM agent_events WHERE rowid IN (
        SELECT rowid FROM agent_events
        WHERE created_at < ? AND run_id IN (SELECT id FROM agent_runs WHERE status IN ('done','error'))
        LIMIT 3000)`).bind(now - (retentionMs || EVENT_DONE_RETENTION_MS)).run();
      n += (d && d.meta && d.meta.changes) || 0;
    } catch (e) {}
    // 2) 兜底：卡死、被回收、run 记录都没了的孤儿事件，最多留 24 小时
    const r = await env.DB.prepare('DELETE FROM agent_events WHERE rowid IN (SELECT rowid FROM agent_events WHERE created_at < ? LIMIT 3000)')
      .bind(now - EVENT_RETENTION_MS).run();
    n += (r && r.meta && r.meta.changes) || 0;
    if (n) await syncStorageStat(env);
    return n;
  } catch (e) { return 0; }
}
let lastExactCheckAt = 0;
async function purgeIfNeeded(env, force, protectId) {
  // 事件老化跟容量无关：哪怕库还很空，跑完的 run 事件也该清掉
  await pruneOldEvents(env);
  // total_bytes 只统计 messages，agent_events 不在里面。所以每半小时无论如何做一次精确统计，
  // 否则「消息不多、事件爆了」这种情况永远触发不到清理。
  const nowTs = Date.now();
  const needExact = !!force || nowTs - lastExactCheckAt > 30 * 60 * 1000;
  if (!needExact) {
    let fast = null;
    try { fast = await env.DB.prepare('SELECT total_bytes, event_bytes FROM storage_stats WHERE id = 1').first(); } catch (e) {}
    const fastSum = Number((fast && fast.total_bytes) || 0) + Number((fast && fast.event_bytes) || 0);
    if (fastSum <= STORAGE_SOFT) return null;
  }
  lastExactCheckAt = nowTs;
  await pruneOldEvents(env);
  let st = await dbStats(env);
  if (!force && st.bytes <= STORAGE_CAP) return st;
  let bytes = st.bytes;
  let dropped = 0;
  for (const pass of [0, 1]) {
    if (bytes <= STORAGE_TARGET) break;
    const { results } = await env.DB.prepare(
      `SELECT s.id AS id, COALESCE(MAX(m.created_at), s.updated_at, s.created_at) AS last
         FROM sessions s LEFT JOIN messages m ON m.session_id = s.id
        GROUP BY s.id ORDER BY last ASC LIMIT 40`).all();
    if (!results || !results.length) break;
    const now = Date.now();
    for (const row of results) {
      // 第一遍放过最近一天还在用的会话；第二遍（仍然超标）才连它们一起清
      if (row.id === protectId) continue; // 刚写入的会话不能自删
      if (pass === 0 && now - Number(row.last || 0) < STORAGE_KEEP_MS) continue;
      const freed = await dropSessionData(env, row.id);
      bytes -= freed;
      dropped++;
      if (bytes <= STORAGE_TARGET) break;
    }
  }
  await syncStorageStat(env);
  if (dropped) console.log(`[storage] pruned ${dropped} sessions`);
  st = await dbStats(env);
  st.dropped = dropped;
  return st;
}
/* ==================== YAONET CLI 客户端（设备授权 + 工具透传） ====================
   CLI 在本机执行命令，模型只负责决策，所以这里不碰 agent_runs / Workflow，
   只做两件事：给客户端发一张长期令牌，以及把客户端给的 tools 原样转给模型。
   ============================================================================ */

async function ensureCliTable(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS cli_devices (
    id TEXT PRIMARY KEY,
    user_code TEXT,
    status TEXT,
    uid TEXT,
    client TEXT,
    created_at INTEGER,
    expires_at INTEGER,
    used_at INTEGER
  )`).run();
}

// 去掉容易看错的 0/O/1/I，八位分两段
function cliUserCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)];
  return s.slice(0, 4) + '-' + s.slice(4);
}

function cliEscape(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// 客户端申请一次授权，返回设备码 + 扫码/点击用的授权链接
async function handleCliDevice(request, env) {
  await ensureCliTable(env);
  let b = {};
  try { b = await request.json(); } catch (e) {}
  const client = String((b && b.client) || 'cli').slice(0, 60);
  const id = crypto.randomUUID();
  const code = cliUserCode();
  const now = Date.now();
  const exp = now + 15 * 6e4;
  await env.DB.prepare('INSERT INTO cli_devices (id, user_code, status, uid, client, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, code, 'pending', '', client, now, exp, 0).run();
  const origin = new URL(request.url).origin;
  return json({
    device_code: id,
    user_code: code,
    verify_url: origin + '/api/cli/authorize?code=' + encodeURIComponent(code),
    interval: 3,
    expires_in: Math.round((exp - now) / 1e3)
  }, 200, request, env);
}

// 授权页：手机扫终端上的二维码就会打开这里，读同源 localStorage 里的登录态一键确认
async function handleCliAuthorizePage(request, env) {
  const url = new URL(request.url);
  const code = String(url.searchParams.get('code') || '');
  let row = null;
  try {
    await ensureCliTable(env);
    row = await env.DB.prepare('SELECT user_code, status, expires_at FROM cli_devices WHERE user_code = ?').bind(code).first();
  } catch (e) {}
  const state = !row ? 'missing'
    : (row.status === 'approved' || row.status === 'consumed') ? 'done'
    : Number(row.expires_at || 0) < Date.now() ? 'expired' : 'pending';

  const body = state === 'missing' ? '<p class="bad">这个设备码不存在，回客户端重新发起一次。</p>'
    : state === 'expired' ? '<p class="bad">设备码已过期，回客户端重新发起。</p>'
    : state === 'done' ? '<p class="ok">这台设备已经授权过了，直接回客户端就行。</p>'
    : '<p id="hint">正在读取你的登录状态…</p><button id="go" disabled>确认授权</button>';

  const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>YAONET 客户端授权</title><style>'
    + 'html,body{margin:0;height:100%;background:#0f1115;color:#e6e8ee;font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC",sans-serif}'
    + 'body{display:flex;align-items:center;justify-content:center;padding:24px}'
    + '.card{width:100%;max-width:380px;background:#171a21;border:1px solid #262b36;border-radius:16px;padding:26px 22px;box-shadow:0 20px 60px rgba(0,0,0,.45)}'
    + 'h1{font-size:17px;margin:0 0 6px;font-weight:600}'
    + '.sub{color:#8b93a7;font-size:13px;margin:0 0 18px}'
    + '.code{font:600 26px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:3px;text-align:center;background:#0f1115;border:1px solid #262b36;border-radius:12px;padding:16px 0;margin:0 0 18px;color:#7fd1a0}'
    + 'button{width:100%;padding:12px;border:0;border-radius:11px;background:#3ecf8e;color:#0b2016;font-weight:700;font-size:15px;cursor:pointer}'
    + 'button:disabled{background:#252b36;color:#6b7382;cursor:default}'
    + '.ok{color:#3ecf8e;margin:0}.bad{color:#ff7b72;margin:0}p{margin:0 0 14px;font-size:14px;color:#a9b1c4}a{color:#7aa2ff}'
    + '</style></head><body><div class="card"><h1>授权 YAONET 客户端</h1>'
    + '<p class="sub">确认后，这台电脑可以用你的账号调用 YAONET AI，命令仍在本机执行。</p>'
    + '<div class="code">' + cliEscape(code || '----') + '</div>' + body
    + '<script>var CODE=' + JSON.stringify(code) + ';'
    + 'var t=null;try{t=localStorage.getItem("yaonet_token")}catch(e){}'
    + 'var hint=document.getElementById("hint"),btn=document.getElementById("go");'
    + 'if(btn){if(!t){hint.innerHTML="你还没登录。先在 <a href=\\"/\\">YAONET AI</a> 登录，再回来打开这个链接。";}'
    + 'else{hint.textContent="已检测到登录状态，点下面按钮即可。";btn.disabled=false;'
    + 'btn.onclick=function(){btn.disabled=true;hint.textContent="正在授权…";'
    + 'fetch("/api/cli/approve",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+t},body:JSON.stringify({user_code:CODE})})'
    + '.then(function(r){return r.json()}).then(function(j){if(j&&j.ok){hint.className="ok";hint.textContent="授权成功，回客户端即可。";}'
    + 'else{btn.disabled=false;hint.className="bad";hint.textContent=(j&&j.error)||"授权失败";}})'
    + '.catch(function(){btn.disabled=false;hint.className="bad";hint.textContent="网络错误，再试一次";});};}}'
    + '</script></div></body></html>';

  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function handleCliApprove(request, env, auth) {
  await ensureCliTable(env);
  let b = {};
  try { b = await request.json(); } catch (e) {}
  const code = String((b && b.user_code) || '').trim().toUpperCase();
  if (!code) return json({ error: '缺少设备码' }, 400, request, env);
  const row = await env.DB.prepare('SELECT id, status, expires_at FROM cli_devices WHERE user_code = ?').bind(code).first();
  if (!row) return json({ error: '设备码不存在' }, 404, request, env);
  if (Number(row.expires_at || 0) < Date.now()) return json({ error: '设备码已过期' }, 410, request, env);
  if (row.status !== 'pending') return json({ error: '这个设备码已经用过了' }, 409, request, env);
  await env.DB.prepare("UPDATE cli_devices SET status = 'approved', uid = ? WHERE id = ?").bind(auth.uid, row.id).run();
  return json({ ok: true }, 200, request, env);
}

// 客户端轮询：授权通过就签发令牌，并标记已消费（同一设备码只能用一次）
async function handleCliPoll(request, env) {
  await ensureCliTable(env);
  const url = new URL(request.url);
  const dev = String(url.searchParams.get('device') || '');
  if (!dev) return json({ error: '缺少 device' }, 400, request, env);
  const row = await env.DB.prepare('SELECT id, status, uid, expires_at FROM cli_devices WHERE id = ?').bind(dev).first();
  if (!row) return json({ status: 'unknown' }, 404, request, env);
  if (row.status === 'consumed') return json({ status: 'consumed' }, 200, request, env);
  if (row.status === 'pending' && Number(row.expires_at || 0) < Date.now()) return json({ status: 'expired' }, 200, request, env);
  if (row.status !== 'approved') return json({ status: 'pending' }, 200, request, env);
  const u = await env.DB.prepare('SELECT id, username, role, token_epoch FROM users WHERE id = ?').bind(row.uid).first();
  if (!u) return json({ status: 'pending' }, 200, request, env);
  const token = await signToken({
    uid: u.id, username: u.username, role: u.role, ep: Number(u.token_epoch || 0), src: 'cli'
  }, env, 30 * 24 * 36e5);
  await env.DB.prepare("UPDATE cli_devices SET status = 'consumed', used_at = ? WHERE id = ?").bind(Date.now(), row.id).run();
  return json({ status: 'approved', token, username: u.username, uid: u.id, expires_in: 30 * 24 * 36e2 }, 200, request, env);
}

async function handleCliMe(request, env, auth) {
  return json({ ok: true, uid: auth.uid, username: auth.username || '', src: auth.src || '' }, 200, request, env);
}

// 一轮模型调用：客户端把本机工具定义传上来，模型返回 tool_calls 由客户端执行。
// 不走 Workflow，不落库，所以不存在"卡死的 agent 实例"。
async function handleCliChat(request, env, auth) {
  const cl = Number(request.headers.get('content-length') || 0);
  if (cl > MAX_BODY_BYTES) return json({ error: '请求体过大' }, 413, request, env);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Invalid JSON' }, 400, request, env); }
  const quota = await checkUserQuota(env, auth);
  if (!quota.ok) return json({ error: quota.msg, code: 'quota' }, 429, request, env);
  const me = quota.user || {};
  const ownAiKey = quota.byok ? String(me.ai_key ? await decryptSecret(env, me.ai_key) : '') : '';
  const envProto = await platformProto(env);
  const genv = ownAiKey
    ? { ...env, AI_API_KEY: ownAiKey, AI_BASE_URL: me.ai_base || env.AI_BASE_URL, AI_MODEL: me.ai_model || env.AI_MODEL, AI_PROTO: String(me.ai_proto || '').trim() ? normalizeProto(me.ai_proto) : envProto }
    : { ...env, AI_PROTO: envProto };
  const allowed = String(env.AVAILABLE_MODELS || env.AI_MODEL || '').split(',').map((x) => x.trim()).filter(Boolean);
  const reqModel = String(body.model || '').trim();
  const model = ownAiKey ? (me.ai_model || reqModel || String(genv.AI_MODEL || ''))
    : (allowed.includes(reqModel) ? reqModel : (env.AI_MODEL || allowed[0]));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) return json({ error: 'Empty messages' }, 400, request, env);
  const tools = Array.isArray(body.tools) && body.tools.length ? body.tools : null;
  const temperature = Number.isFinite(Number(body.temperature)) ? Number(body.temperature) : undefined;

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      let closed = false;
      const send = (obj) => {
        if (closed) return;
        try { ctrl.enqueue(enc.encode('data: ' + JSON.stringify(obj) + '\n\n')); } catch (e) { closed = true; }
      };
      const timer = setInterval(() => send({ ping: 1 }), 15e3);
      try {
        const turn = await callModel(messages, genv, {
          tools,
          model,
          temperature,
          onDelta: (t) => send({ delta: t }),
          onReasoning: (t) => send({ reasoning: t })
        });
        const text = (turn && turn.text != null) ? turn.text : ((turn && turn.content) || '');
        const reason = (turn && turn.reason != null) ? turn.reason : ((turn && turn.reasoning) || '');
        const tcs = (turn && turn.toolCalls) || (turn && turn.tool_calls) || [];
        send({ done: true, text, reasoning: reason, tool_calls: tcs, finish: (turn && turn.finishReason) || '', model });
      } catch (e) {
        send({ error: String((e && e.message) || e) });
      } finally {
        clearInterval(timer);
        if (!closed) {
          try { ctrl.enqueue(enc.encode('data: [DONE]\n\n')); ctrl.close(); } catch (e) {}
        }
      }
    }
  });
  return new Response(stream, { headers: sseHeaders() });
}

/* ==================== 临时调试接口（排查用，事后删除） ==================== */
async function handleDbg(request, env) {
  const u = new URL(request.url);
  const q = String(u.searchParams.get('q') || 'ping');
  const t0 = Date.now();
  try {
    if (q === 'ping') return json({ ok: true, build: 'dbg-1', now: Date.now() }, 200, request, env);

    if (q === 'users') {
      const r = await env.DB.prepare(
        `SELECT id, username, role, status, ai_base, ai_model,
                length(ai_key) AS key_len, length(ib_key) AS ib_len, ib_machine,
                quota_tokens, month_tokens, created_at
           FROM users ORDER BY created_at ASC`
      ).all();
      return json({ rows: r.results || [] }, 200, request, env);
    }

    if (q === 'runs') {
      const limit = Math.min(50, Number(u.searchParams.get('limit') || 10) || 10);
      const r = await env.DB.prepare(
        `SELECT id, session_id, status, created_at, updated_at, owner, message_id
           FROM agent_runs ORDER BY updated_at DESC LIMIT ?`
      ).bind(limit).all();
      return json({ rows: r.results || [], now: Date.now() }, 200, request, env);
    }

    if (q === 'env') {
      // 只回显平台配置的“形状”，不回显密钥本体
      return json({
        ai_base: String(env.AI_BASE_URL || ''),
        ai_model: String(env.AI_MODEL || ''),
        has_api_key: !!String(env.AI_API_KEY || ''),
        api_key_len: String(env.AI_API_KEY || '').length,
        available_models: String(env.AVAILABLE_MODELS || ''),
        resume_base: String(env.RESUME_BASE_URL || ''),
        max_output_tokens: String(env.MAX_OUTPUT_TOKENS || ''),
        ai_proto: String(env.AI_PROTO || '(未设置)'),
        proto_effective: normalizeProto(env.AI_PROTO),
      }, 200, request, env);
    }

    // 用某个用户自己的配置（或平台配置）真实打一次上游，直接看返回什么
    if (q === 'probe') {
      const uid = String(u.searchParams.get('uid') || '');
      const stream = u.searchParams.get('stream') === '1';
      let row = null;
      if (uid) {
        row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
        if (!row) return json({ error: 'user not found', uid }, 404, request, env);
      }
      const ownKey = row && row.ai_key ? await decryptSecret(env, row.ai_key) : '';
      const key = ownKey || String(env.AI_API_KEY || '');
      const base = String((row && row.ai_base) || env.AI_BASE_URL || '').replace(/\/+$/, '');
      const model = String((row && row.ai_model) || env.AI_MODEL || '');
      const src = ownKey ? 'own' : 'env';
      if (!base || !key) return json({ error: 'missing config', src, base, model }, 400, request, env);

      const url = base + '/chat/completions';
      const started = Date.now();
      let status = 0, body = '', err = '';
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify({ model, messages: [{ role: 'user', content: 'ping' }], max_tokens: 16, stream: !!stream }),
          signal: AbortSignal.timeout(25000),
        });
        status = res.status;
        body = (await res.text()).slice(0, 800);
      } catch (e) {
        err = String((e && (e.name + ': ' + e.message)) || e);
      }
      return json({
        uid: uid || '(env)', src, base, model, url,
        key_tail: key ? key.slice(-4) : '', key_len: key.length,
        status, ms: Date.now() - started, err, body,
      }, 200, request, env);
    }

    // 检查存进去的 key 文本本身是否有粘贴污染（空格/换行/引号/多余前缀）
    if (q === 'keychk') {
      const uid = String(u.searchParams.get('uid') || '');
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
      if (!row) return json({ error: 'user not found', uid }, 404, request, env);
      const raw = row.ai_key ? await decryptSecret(env, row.ai_key) : '';
      const k = String(raw || '');
      return json({
        uid,
        base: row.ai_base || '',
        model: row.ai_model || '',
        len: k.length,
        len_trimmed: k.trim().length,
        has_space: /\s/.test(k),
        has_newline: /[\r\n]/.test(k),
        has_wrap_quote: /^["'`]|["'`]$/.test(k),
        has_bearer_prefix: /^bearer\s/i.test(k),
        ascii_only: /^[\x21-\x7e]+$/.test(k),
        prefix: k ? k.slice(0, 3) + '***' : '',
        tail: k ? k.slice(-4) : '',
      }, 200, request, env);
    }

    if (q === 'run') {
      const id = String(u.searchParams.get('id') || '');
      const row = await env.DB.prepare('SELECT * FROM agent_runs WHERE id = ?').bind(id).first();
      if (!row) return json({ error: 'not found' }, 404, request, env);
      let keys = null;
      try { keys = Object.keys(JSON.parse(row.state || '{}')); } catch (e) { keys = 'parse_error'; }
      let nmsg = 0, nconvo = 0;
      try { const st = JSON.parse(row.state || '{}'); nconvo = Array.isArray(st.messages) ? st.messages.length : 0; } catch (e) {}
      return json({
        id: row.id, session_id: row.session_id, status: row.status, owner: row.owner,
        message_id: row.message_id, created_at: row.created_at, updated_at: row.updated_at,
        age_sec: Math.round((Date.now() - Number(row.updated_at || 0)) / 1000),
        state_keys: keys, convo_len: nconvo, state_bytes: String(row.state || '').length,
      }, 200, request, env);
    }

    if (q === 'events') {
      const rid = String(u.searchParams.get('run') || '');
      const limit = Math.min(100, Number(u.searchParams.get('limit') || 30) || 30);
      const r = await env.DB.prepare(
        'SELECT seq, data, created_at FROM agent_events WHERE run_id = ? ORDER BY seq DESC LIMIT ?'
      ).bind(rid, limit).all();
      return json({ run: rid, rows: (r.results || []).map((x) => ({ seq: x.seq, at: x.created_at, p: String(x.data || '').slice(0, 220) })) }, 200, request, env);
    }

    // 用“带工具 + 大 max_tokens”的完整请求体复现真实 chat 场景（30s 上限）
    if (q === 'probe2') {
      const uid = String(u.searchParams.get('uid') || '');
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
      if (!row) return json({ error: 'user not found' }, 404, request, env);
      const ownKey = row.ai_key ? await decryptSecret(env, row.ai_key) : '';
      const key = ownKey || String(env.AI_API_KEY || '');
      const base = String(row.ai_base || env.AI_BASE_URL || '').replace(/\/+$/, '');
      const model = String(row.ai_model || env.AI_MODEL || '');
      const body = {
        model,
        messages: [
          { role: 'system', content: 'You are a helpful assistant with tools.' },
          { role: 'user', content: 'ping' },
        ],
        stream: true,
        max_tokens: 65535,
        tools: [{ type: 'function', function: { name: 'noop', description: 'noop', parameters: { type: 'object', properties: {} } } }],
        tool_choice: 'auto',
      };
      const st = Date.now();
      let status = 0, bodyTxt = '', err = '', firstByteMs = null;
      try {
        const res = await fetch(base + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30000),
        });
        status = res.status;
        firstByteMs = Date.now() - st;
        bodyTxt = (await res.text()).slice(0, 400);
      } catch (e) { err = String((e && (e.name + ': ' + e.message)) || e); }
      return json({ uid, src: ownKey ? 'own' : 'env', model, max_tokens: 65535, tools: true,
        status, first_byte_ms: firstByteMs, total_ms: Date.now() - st, err, body: bodyTxt }, 200, request, env);
    }

    // 原始响应探针：参数化 stream / max_tokens / tools，看清上游到底吐了什么
    if (q === 'raw') {
      const uid = String(u.searchParams.get('uid') || '');
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
      if (!row) return json({ error: 'user not found' }, 404, request, env);
      const key = row.ai_key ? await decryptSecret(env, row.ai_key) : String(env.AI_API_KEY || '');
      const base = String(row.ai_base || env.AI_BASE_URL || '').replace(/\/+$/, '');
      const model = String(row.ai_model || env.AI_MODEL || '');
      const stream = u.searchParams.get('stream') !== '0';
      const mt = Number(u.searchParams.get('mt') || 64) || 64;
      const withTools = u.searchParams.get('tools') === '1';
      // run=<runId> 时用那次真实运行的完整上下文重放，定位“为什么真实请求没内容”
      const runRef = String(u.searchParams.get('run') || '');
      let msgs = [{ role: 'user', content: 'ping' }];
      let ctxInfo = 'simple';
      if (runRef) {
        const rr = await env.DB.prepare('SELECT state FROM agent_runs WHERE id = ?').bind(runRef).first();
        if (rr && rr.state) {
          try {
            const stj = JSON.parse(rr.state);
            const arr = Array.isArray(stj.messages) ? stj.messages : [];
            if (arr.length) {
              // 原样保留 content（可能是数组/多模态结构），否则重放出来的请求和真实请求不是一回事
              msgs = arr.map((m) => {
                const o = { role: m.role, content: m.content };
                if (m.tool_calls) o.tool_calls = m.tool_calls;
                if (m.tool_call_id) o.tool_call_id = m.tool_call_id;
                return o;
              });
              const detail = arr.map((m, i) => {
                const c = m.content;
                const t = Array.isArray(c) ? 'arr' + c.length : (c === null ? 'null' : typeof c);
                const len = typeof c === 'string' ? c.length : -1;
                return i + ':' + m.role + '=' + t + '/' + len;
              }).join(' ');
              ctxInfo = 'run:' + arr.length + ' msgs | ' + detail;
            }
          } catch (e) { ctxInfo = 'parse_error'; }
        }
      }
      if (u.searchParams.get('sanitize') === '1') {
        msgs = msgs
          .filter((m) => !(m.role === 'assistant' && !String(m.content || '').trim()))
          .map((m) => (String(m.content || '').trim() ? m : { ...m, content: m.role === 'tool' ? '(空)' : '' }));
      }
      const body = {
        model,
        messages: msgs,
        stream,
        max_tokens: mt,
      };
      if (withTools) {
        body.tools = [{ type: 'function', function: { name: 'noop', description: 'noop', parameters: { type: 'object', properties: {} } } }];
        body.tool_choice = 'auto';
      }
      const extraRaw = String(u.searchParams.get('extra') || '');
      if (extraRaw) {
        try { Object.assign(body, JSON.parse(extraRaw)); } catch (e) { /* 忽略非法 JSON */ }
      }
      const proto = String(u.searchParams.get('proto') || '');
      const st = Date.now();
      let status = 0, ctype = '', bytes = 0, text = '', err = '', done = false;
      try {
        // proto=anthropic：走 AMD 原生支持的 Anthropic 协议，思考内容以 thinking block 形式返回
        const isAnth = proto === 'anthropic';
        const anthBody = {
          model,
          max_tokens: mt,
          messages: [{ role: 'user', content: '用一句话说明 AMD ROCm 是什么' }],
          thinking: { type: 'enabled', budget_tokens: Math.max(1024, Math.floor(mt / 2)) },
        };
        if (u.searchParams.get('tools') === '1') {
          anthBody.tools = [{ name: 'noop', description: 'noop', input_schema: { type: 'object', properties: {} } }];
          anthBody.tool_choice = { type: 'auto' };
        }
        const res = await fetch(base + (isAnth ? '/messages' : '/chat/completions'), {
          method: 'POST',
          headers: isAnth
            ? { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }
            : { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify(isAnth ? anthBody : body),
          signal: AbortSignal.timeout(isAnth ? 45000 : 20000),
        });
        status = res.status;
        ctype = String(res.headers.get('content-type') || '');
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        const deadline = Date.now() + (proto === 'anthropic' ? 40000 : 12000);
        while (Date.now() < deadline && text.length < 9000) {
          const race = await Promise.race([
            reader.read(),
            new Promise((r) => setTimeout(() => r({ timeout: true }), Math.max(1, deadline - Date.now()))),
          ]);
          if (race && race.timeout) { err = 'read_timeout'; break; }
          if (race.done) { done = true; break; }
          bytes += race.value.length;
          text += dec.decode(race.value, { stream: true });
        }
        try { await reader.cancel(); } catch (e) {}
      } catch (e) { err = String((e && (e.name + ': ' + e.message)) || e); }
      return json({
        status, content_type: ctype, stream, max_tokens: mt, tools: withTools, ctx: ctxInfo,
        bytes_read: bytes, body_ended: done, ms: Date.now() - st, err,
        has_sse: text.indexOf('data:') !== -1,
        reason_chars: (() => { let n = 0, m2; const re = /"reasoning_content"\s*:\s*"((?:[^"\\]|\\.)*)"/g; while ((m2 = re.exec(text))) n += m2[1].length; return n; })(),
        content_chars: (() => { let n = 0, m2; const re = /"content"\s*:\s*"((?:[^"\\]|\\.)*)"/g; while ((m2 = re.exec(text))) n += m2[1].length; return n; })(),
        usage_reasoning: (() => { const m2 = [...text.matchAll(/"reasoning_tokens"\s*:\s*(\d+)/g)]; return m2.length ? Number(m2[m2.length - 1][1]) : null; })(),
        usage_completion: (() => { const m2 = [...text.matchAll(/"completion_tokens"\s*:\s*(\d+)/g)]; return m2.length ? Number(m2[m2.length - 1][1]) : null; })(),
        tail: text.slice(-500),
        sample: text.slice(0, 1500),
      }, 200, request, env);
    }

    // 造一个最小 run 并直接触发 AgentWorkflow，用来验证 Workflow 是否会正常收尾
    if (q === 'newrun') {
      const uid = String(u.searchParams.get('uid') || '');
      const agentMode = u.searchParams.get('agent') === '1';
      const runId = crypto.randomUUID();
      const sessionId = 's_dbg_' + runId.slice(0, 8);
      const now = Date.now();
      const owner = 'dbgowner-' + now;
      const st = {
        v: 1, runId, sessionId, model: '', searchEnabled: false, agentMode, uid,
        dbgProbe: u.searchParams.get('dbgProbe') === '1',
        messages: [
          { role: 'system', content: u.searchParams.get('sys') || '你是测试助手。只回复两个字：你好' },
          { role: 'user', content: u.searchParams.get('prompt') || '你好' },
        ],
        acc: '', rAcc: '', tCalls: [], timeline: [],
      };
      await env.DB.prepare(`INSERT INTO agent_runs (id, session_id, status, state, wake_at, created_at, updated_at, owner, user_id)
        VALUES (?, ?, 'queued', ?, NULL, ?, ?, ?, ?)`)
        .bind(runId, sessionId, JSON.stringify(st), now, now, owner, uid || null).run();
      const wf = await env.AGENT_WORKFLOW.create({ params: { runId, owner } });
      await wfRemember(env, runId, wf);
      return json({ runId, sessionId, owner, wf_id: String((wf && wf.id) || '') }, 200, request, env);
    }

    if (q === 'dbinfo') {
      const out = {};
      try {
        const cols = await env.DB.prepare('PRAGMA table_info(messages)').all();
        out.message_cols = (cols.results || []).map((c) => c.name);
      } catch (e) { out.message_cols = 'ERR:' + String(e.message); }
      try { out.storage_stats = await env.DB.prepare('SELECT * FROM storage_stats WHERE id = 1').first(); }
      catch (e) { out.storage_stats = 'ERR:' + String(e.message); }
      try { const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM messages').first(); out.messages = c && c.n; }
      catch (e) { out.messages = 'ERR:' + String(e.message); }
      try { const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM agent_events').first(); out.events = c && c.n; }
      catch (e) { out.events = 'ERR:' + String(e.message); }
      try { const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM agent_runs').first(); out.runs = c && c.n; }
      catch (e) { out.runs = 'ERR:' + String(e.message); }
      try {
        const r = await env.DB.prepare('SELECT id, session_id, role, length(content) AS clen, run_id, agent_mode FROM messages ORDER BY id DESC LIMIT 5').all();
        out.last_messages = r.results || [];
      } catch (e) { out.last_messages = 'ERR:' + String(e.message); }
      return json(out, 200, request, env);
    }

    // 写入探针：确认真实错误信息（D1 配额/只读/锁）
    if (q === 'wtest') {
      const out = {};
      const t = Date.now();
      try {
        await env.DB.prepare('INSERT OR REPLACE INTO agent_events (run_id, seq, data, created_at) VALUES (?, ?, ?, ?)')
          .bind('__dbg_probe__', 1, '{}', t).run();
        out.event_insert = 'ok';
      } catch (e) { out.event_insert = String((e && (e.name + ': ' + e.message)) || e); }
      const sess = String(u.searchParams.get('session') || '');
      if (sess) {
        try {
          const ins = await env.DB.prepare("INSERT INTO messages (session_id, role, content, reasoning_content, tool_calls, image_data, created_at, size_bytes, agent_mode, run_id) VALUES (?, 'assistant', 'dbg', '', '[]', NULL, ?, 3, 0, NULL)")
            .bind(sess, t).run();
          out.message_insert = 'ok';
          const nid = ins && ins.meta ? ins.meta.last_row_id : 0;
          try { await env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(nid).run(); } catch (e) {}
        } catch (e) { out.message_insert = String((e && (e.name + ': ' + e.message)) || e); }
        try {
          const r = await env.DB.prepare('SELECT id FROM sessions WHERE id = ?').bind(sess).first();
          out.session_exists = !!r;
        } catch (e) { out.session_exists = 'ERR:' + String(e.message); }
      }
      try {
        await env.DB.prepare('UPDATE storage_stats SET total_bytes = total_bytes + 0 WHERE id = 1').run();
        out.stats_update = 'ok';
      } catch (e) { out.stats_update = String((e && (e.name + ': ' + e.message)) || e); }
      return json(out, 200, request, env);
    }

    // 备份并清空某用户的 BYOK 配置（回落平台 key），返回完整备份以便随时还原
    if (q === 'clearb') {
      const uid = String(u.searchParams.get('uid') || '');
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
      if (!row) return json({ error: 'user not found', uid }, 404, request, env);
      const backup = {
        id: row.id, username: row.username, ai_base: row.ai_base, ai_model: row.ai_model,
        ai_key: row.ai_key, ib_key: row.ib_key, ib_machine: row.ib_machine,
      };
      const r = await env.DB.prepare('UPDATE users SET ai_base = NULL, ai_model = NULL, ai_key = NULL WHERE id = ?').bind(uid).run();
      const after = await env.DB.prepare('SELECT ai_base, ai_model, length(ai_key) AS klen FROM users WHERE id = ?').bind(uid).first();
      return json({ uid, changed: Number((r.meta && (r.meta.changes || r.meta.changed_rows)) || 0), after, backup }, 200, request, env);
    }

    // 用平台 key 试指定模型是否可用
    if (q === 'userproto') {
      const uid = String(u.searchParams.get('uid') || '');
      const setTo = String(u.searchParams.get('set') || '');
      if (!uid) return json({ error: 'uid required' }, 400, request, env);
      if (setTo) {
        await env.DB.prepare('UPDATE users SET ai_proto = ? WHERE id = ?').bind(normalizeProto(setTo), uid).run();
      }
      const row = await env.DB.prepare('SELECT ai_proto FROM users WHERE id = ?').bind(uid).first();
      return json({ uid, ai_proto: String((row && row.ai_proto) || ''), effective: String((row && row.ai_proto) || '') ? normalizeProto(row.ai_proto) : await platformProto(env) }, 200, request, env);
    }

    if (q === 'platformproto') {
      const setTo = String(u.searchParams.get('set') || '');
      if (setTo) await setSetting(env, 'platform_ai_proto', normalizeProto(setTo));
      const saved = await getSetting(env, 'platform_ai_proto', '');
      return json({
        saved, source: saved ? 'db' : 'env',
        env_value: String(env.PLATFORM_AI_PROTO || ''),
        effective: await platformProto(env),
      }, 200, request, env);
    }

    if (q === 'migrate') {
      // 触发一次建表/加列迁移（SQLite 的 ADD COLUMN 没有 IF NOT EXISTS，靠吞异常实现幂等）
      try { await ensureUserSchema(env); } catch (e) { return json({ error: String((e && e.message) || e) }, 500, request, env); }
      const cols = await env.DB.prepare('PRAGMA table_info(users)').all();
      return json({ ok: true, columns: (cols.results || []).map((c) => c.name) }, 200, request, env);
    }

    if (q === 'models') {
      const uid = String(u.searchParams.get('uid') || '');
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
      if (!row) return json({ error: 'user not found' }, 404, request, env);
      const key = row.ai_key ? await decryptSecret(env, row.ai_key) : String(env.AI_API_KEY || '');
      const base = String(row.ai_base || env.AI_BASE_URL || '').replace(/\/+$/, '');
      let status = 0, out = '';
      try {
        const res = await fetch(base + '/models', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(15000) });
        status = res.status;
        const t = await res.text();
        let ids = [];
        try {
          const j = JSON.parse(t);
          ids = (j.data || j.models || []).map((m) => m.id || m.name || '').filter(Boolean);
        } catch (e) { out = t.slice(0, 500); }
        return json({ status, count: ids.length, ids, raw: out }, 200, request, env);
      } catch (e) {
        return json({ status, error: String((e && e.message) || e) }, 200, request, env);
      }
    }

    if (q === 'trymodel') {
      const m = String(u.searchParams.get('m') || '');
      const key = String(env.AI_API_KEY || '');
      const base = String(env.AI_BASE_URL || '').replace(/\/+$/, '');
      const st = Date.now();
      let status = 0, body = '', err = '';
      try {
        const res = await fetch(base + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify({ model: m, messages: [{ role: 'user', content: 'ping' }], max_tokens: 16, stream: false }),
          signal: AbortSignal.timeout(25000),
        });
        status = res.status;
        body = (await res.text()).slice(0, 260);
      } catch (e) { err = String((e && (e.name + ': ' + e.message)) || e); }
      return json({ model: m, status, ms: Date.now() - st, err, body }, 200, request, env);
    }

    // 维护：把卡死的运行态 run 标成 error，让前端停止无限等待
    if (q === 'fixrun') {
      const id = String(u.searchParams.get('id') || '');
      const r = await env.DB.prepare(
        "UPDATE agent_runs SET status = 'error', updated_at = ? WHERE id = ? AND status IN ('waiting','running')"
      ).bind(Date.now(), id).run();
      return json({ id, changed: Number((r.meta && (r.meta.changes || r.meta.changed_rows)) || 0) }, 200, request, env);
    }

    // 用同一把用户 key 试几个候选端点，判断是“key 失效”还是“路径填错”
    if (q === 'discover') {
      const uid = String(u.searchParams.get('uid') || '');
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
      if (!row) return json({ error: 'user not found', uid }, 404, request, env);
      const key = row.ai_key ? await decryptSecret(env, row.ai_key) : '';
      if (!key) return json({ error: 'no own key' }, 400, request, env);
      const model = String(row.ai_model || 'DeepSeek-V4.1-Flash');
      const cands = [
        ['https://developer.amd.com.cn/radeon/api/v1/models', 'GET', null],
        ['https://developer.amd.com.cn/radeon/v1/chat/completions', 'POST', model],
        ['https://developer.amd.com.cn/api/v1/chat/completions', 'POST', model],
        ['https://developer.amd.com.cn/v1/chat/completions', 'POST', model],
        [String(row.ai_base || '').replace(/\/+$/, '') + '/models', 'GET', null],
      ];
      const out = [];
      for (const [url, method, m] of cands) {
        if (!url.startsWith('https://developer.amd.com.cn/')) continue;
        const st = Date.now();
        let status = 0, body = '', err = '';
        try {
          const res = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
            body: method === 'POST' ? JSON.stringify({ model: m, messages: [{ role: 'user', content: 'ping' }], max_tokens: 8 }) : undefined,
            signal: AbortSignal.timeout(15000),
          });
          status = res.status;
          body = (await res.text()).slice(0, 220);
        } catch (e) { err = String((e && e.message) || e); }
        out.push({ url, method, status, ms: Date.now() - st, err, body });
      }
      return json({ uid, key_tail: key.slice(-4), key_len: key.length, results: out }, 200, request, env);
    }

    return json({ error: 'unknown q', q, supported: ['ping', 'users', 'runs', 'env', 'probe', 'keychk', 'discover'] }, 400, request, env);
  } catch (e) {
    return json({ error: String((e && e.message) || e), ms: Date.now() - t0 }, 500, request, env);
  }
}
