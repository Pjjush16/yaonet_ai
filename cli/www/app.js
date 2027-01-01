'use strict';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};

const S = {
  me: null,
  sid: null,
  sessions: [],
  busy: false,
  ac: null,
  cur: null,        // 当前正在生成的助手节点
  locked: false,    // 该节点已定稿，下一段增量要另起一个
};

/* ---------------- 请求 ---------------- */

async function api(path, opt = {}) {
  const r = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opt,
  });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json().catch(() => ({})) : null;
  if (!r.ok) throw new Error((data && data.error) || 'HTTP ' + r.status);
  return data;
}

/* ---------------- 启动 ---------------- */

async function boot() {
  try {
    const st = await api('/api/state');
    if (!st.logged_in) return showPair(st.device);
    await enter();
  } catch (e) {
    $('#boot').innerHTML = '<div class="boot-mark">连接不上本机服务</div>';
  }
}

function showPair(dev) {
  $('#boot').classList.add('hidden');
  $('#pair').classList.remove('hidden');
  paintPair(dev);
  const t = setInterval(async () => {
    try {
      const st = await api('/api/state');
      paintPair(st.device);
      if (st.logged_in) {
        clearInterval(t);
        $('#pair').classList.add('hidden');
        await enter();
      }
    } catch (_) {}
  }, 1500);

  $('#pair-restart').onclick = async () => {
    await api('/api/dev/restart', { method: 'POST', body: '{}' });
  };
}

function paintPair(d) {
  if (!d) return;
  if (d.qr) $('#qr').src = d.qr;
  $('#code').textContent = d.user_code || '—';
  const link = $('#pair-link');
  if (d.url) { link.href = d.url; link.style.display = 'block'; } else link.style.display = 'none';
  const map = {
    waiting: '等待授权…（授权后这个页面会自动进入）',
    approved: '已授权，正在进入…',
    expired: '二维码过期了，点下面重新生成',
    error: '生成失败：' + (d.err || '未知错误'),
  };
  $('#pair-state').textContent = map[d.state] || '等待授权…';
}

async function enter() {
  $('#boot').classList.add('hidden');
  $('#app').classList.remove('hidden');
  S.me = await api('/api/me');
  $('#loc-host').textContent = S.me.host || '本机';
  $('#loc-path').textContent = S.me.cwd || '—';
  $('#loc-path').title = S.me.cwd || '';
  $('#who-name').textContent = S.me.username || '已登录';
  $('#who-host').textContent = S.me.host || '';
  $('#avatar').textContent = (S.me.username || 'Y').slice(0, 1).toUpperCase();
  setPerm(S.me.perm_level);
  S.sessions = S.me.sessions || [];
  renderChats();
  if (S.sessions.length) await open(S.sessions[0].id);
  else await newSession();
}

/* ---------------- 会话 ---------------- */

function renderChats() {
  const box = $('#chats');
  box.innerHTML = '';
  if (!S.sessions.length) {
    box.appendChild(el('div', 'chat-item', '还没有会话'));
    return;
  }
  for (const s of S.sessions) {
    const b = el('button', 'chat-item' + (s.id === S.sid ? ' on' : ''));
    b.type = 'button';
    b.appendChild(el('span', 't', s.title || '未命名'));
    b.appendChild(el('span', 'm', `${s.count || 0} 条`));
    b.onclick = () => { if (!S.busy) open(s.id); };
    box.appendChild(b);
  }
}

async function newSession() {
  if (S.busy) return;
  const s = await api('/api/sessions', { method: 'POST', body: '{}' });
  S.sessions.unshift({ id: s.id, title: s.title, count: 0 });
  renderChats();
  await open(s.id);
}

async function open(id) {
  if (S.busy) stop();
  S.sid = id;
  renderChats();
  const data = await api('/api/sessions/' + id);
  renderHistory(data.msgs || []);
  $('#app').classList.remove('drawer');
}

/* ---------------- 渲染：历史 ---------------- */

function renderHistory(msgs) {
  const st = $('#stream');
  st.innerHTML = '';
  const wrap = el('div', 'wrap');
  st.appendChild(wrap);
  S.cur = null;
  if (!msgs.length) { wrap.appendChild(emptyState()); return; }

  const toolOut = new Map();
  for (const m of msgs) if (m.role === 'tool') toolOut.set(m.tool_call_id, m);

  for (const m of msgs) {
    if (m.role === 'user') wrap.appendChild(userBubble(m.content));
    else if (m.role === 'assistant') {
      const node = el('div', 'msg assistant');
      const box = el('div', 'wrap-in');
      if (m.content) box.appendChild(renderMD(m.content));
      node.appendChild(box);
      for (const c of m.tool_calls || []) {
        const r = toolOut.get(c.id);
        const card = toolCard(c.function.name, summarize(c.function.name, c.function.arguments), c.id);
        if (r) fillTool(card, true, r.content || '');
        else fillTool(card, false, '（没有结果记录）');
        node.appendChild(card);
      }
      node.appendChild(msgActions(m.content || ''));
      wrap.appendChild(node);
    }
  }
  scrollBottom(true);
}

function emptyState() {
  const box = el('div', 'empty');
  box.appendChild(el('div', 'empty-mark', 'Y'));
  box.appendChild(el('h2', '', '在这台机器上，直说要做什么'));
  const p = el('p');
  p.innerHTML = '它能读写工作目录里的文件、跑命令、看目录结构。危险动作会先弹窗问你。';
  box.appendChild(p);
  const chips = el('div', 'chips');
  ['看看这个目录里有什么', '跑一下 git status 看有没有没提交的', '把 README 里过时的说明改掉'].forEach((t) => {
    const c = el('button', 'chip', t);
    c.type = 'button';
    c.onclick = () => { $('#input').value = t; autoGrow(); $('#input').focus(); };
    chips.appendChild(c);
  });
  box.appendChild(chips);
  return box;
}

function userBubble(text) {
  const n = el('div', 'msg user');
  n.appendChild(el('div', 'bubble', text));
  return n;
}

function msgActions(text) {
  const bar = el('div', 'msg-actions');
  const cp = el('button', 'act');
  cp.type = 'button';
  cp.innerHTML = '⧉ 复制';
  cp.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      cp.textContent = '已复制';
      setTimeout(() => (cp.innerHTML = '⧉ 复制'), 1200);
    } catch (_) {}
  };
  bar.appendChild(cp);
  return bar;
}

/* ---------------- 渲染：工具卡 ---------------- */

function summarize(name, rawArgs) {
  let a = {};
  try { a = JSON.parse(rawArgs || '{}'); } catch (_) {}
  switch (name) {
    case 'run_shell': return a.command || '';
    case 'read_file': case 'list_dir': case 'write_file': case 'edit_file': return a.path || '';
    case 'glob': return a.pattern || '';
    case 'grep': return (a.pattern || '') + '  ' + (a.path || '');
    default: return rawArgs ? rawArgs.slice(0, 80) : '';
  }
}

function toolCard(name, argText, id) {
  const card = el('div', 'tool running');
  card.dataset.id = id || '';
  const head = el('div', 'tool-head');
  head.appendChild(el('span', 'dot'));
  head.appendChild(el('span', 'tool-name', name));
  const arg = el('span', 'tool-arg', argText || '');
  arg.title = argText || '';
  head.appendChild(arg);
  const tog = el('button', 'tool-toggle', '展开');
  tog.type = 'button';
  head.appendChild(tog);
  card.appendChild(head);
  const out = el('pre', 'tool-out');
  card.appendChild(out);

  tog.onclick = () => {
    card.classList.toggle('open');
    tog.textContent = card.classList.contains('open') ? '收起' : '展开';
  };
  head.onclick = (e) => { if (e.target !== tog) tog.click(); };
  return card;
}

function fillTool(card, ok, text) {
  card.classList.remove('running');
  card.classList.add(ok ? 'ok' : 'fail');
  const out = card.querySelector('.tool-out');
  out.textContent = text || '（无输出）';
}

/* ---------------- 渲染：markdown ---------------- */

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function inline(s) {
  s = s.replace(/`([^`]+)`/g, (_, c) => '<code>' + c + '</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return s;
}

function renderMD(src) {
  const root = el('div', 'body');
  const blocks = [];
  src = src.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    blocks.push(code.replace(/\n$/, ''));
    return '\u0000' + (blocks.length - 1) + '\u0000';
  });

  const lines = src.split('\n');
  let i = 0;
  let html = '';

  const flushList = (ordered, items) => {
    html += `<${ordered ? 'ol' : 'ul'}>` + items.map((t) => '<li>' + inline(esc(t)) + '</li>').join('') + `</${ordered ? 'ol' : 'ul'}>`;
  };

  while (i < lines.length) {
    const line = lines[i];
    const ph = line.match(/^\u0000(\d+)\u0000$/);
    if (ph) {
      html += '<pre><code>' + esc(blocks[+ph[1]]) + '</code></pre>';
      i++; continue;
    }
    if (!line.trim()) { i++; continue; }

    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) { html += `<h${Math.min(h[1].length, 3)}>` + inline(esc(h[2])) + `</h${Math.min(h[1].length, 3)}>`; i++; continue; }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*+]\s+/, ''));
      flushList(false, items); continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ''));
      flushList(true, items); continue;
    }
    if (/^>\s?/.test(line)) {
      const items = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) items.push(lines[i++].replace(/^>\s?/, ''));
      html += '<blockquote>' + inline(esc(items.join(' '))) + '</blockquote>'; continue;
    }
    if (/^\|.*\|$/.test(line) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1])) {
      const head = line.split('|').slice(1, -1).map((x) => x.trim());
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i])) rows.push(lines[i++].split('|').slice(1, -1).map((x) => x.trim()));
      html += '<table><thead><tr>' + head.map((c) => '<th>' + inline(esc(c)) + '</th>').join('') + '</tr></thead><tbody>' +
        rows.map((r) => '<tr>' + r.map((c) => '<td>' + inline(esc(c)) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*[-*+]\s|\s*\d+[.)]\s|>\s?|\|)/.test(lines[i]) && !/^\u0000\d+\u0000$/.test(lines[i])) {
      para.push(lines[i++]);
    }
    if (para.length) html += '<p>' + inline(esc(para.join('\n'))).replace(/\n/g, '<br>') + '</p>';
  }
  root.innerHTML = html;
  return root;
}

/* ---------------- 发送 ---------------- */

function setBusy(v) {
  S.busy = v;
  $('#send').disabled = v;
  $('#btn-stop').hidden = !v;
  $('#hint').textContent = v ? '生成中… Esc 停止' : 'Enter 发送 · Shift+Enter 换行 · Esc 停止';
}

function stop() {
  if (S.ac) S.ac.abort();
  S.ac = null;
}

function nearBottom() {
  const st = $('#stream');
  return st.scrollHeight - st.scrollTop - st.clientHeight < 160;
}

function scrollBottom(force) {
  const st = $('#stream');
  if (force || nearBottom()) st.scrollTop = st.scrollHeight;
}

function newAssistantNode() {
  const st = $('#stream');
  let wrap = st.querySelector('.wrap');
  if (!wrap) { wrap = el('div', 'wrap'); st.appendChild(wrap); }
  const node = el('div', 'msg assistant');
  const box = el('div', 'wrap-in');
  node._body = el('div', 'body');
  box.appendChild(node._body);
  node.appendChild(box);
  wrap.appendChild(node);
  S.cur = node;
  return node;
}

function ensureCur() {
  if (!S.cur || S.locked) {
    S.cur = newAssistantNode();
    S.locked = false;
  }
  return S.cur;
}

// 工具卡挂在本轮已定稿的节点上，不另起新节点
function curNode() {
  if (!S.cur) S.cur = newAssistantNode();
  return S.cur;
}

async function send() {
  const input = $('#input');
  const text = input.value.trim();
  if (!text || S.busy) return;

  const st = $('#stream');
  if (st.querySelector('.empty')) st.innerHTML = '';   // 第一条消息要把空态收掉
  let wrap = st.querySelector('.wrap');
  if (!wrap) { wrap = el('div', 'wrap'); st.appendChild(wrap); }
  wrap.appendChild(userBubble(text));
  scrollBottom(true);

  input.value = '';
  autoGrow();
  S.cur = null;
  S.locked = false;
  setBusy(true);

  const ac = new AbortController();
  S.ac = ac;

  let buffer = '';
  let renderTimer = null;
  const scheduleRender = () => {
    if (renderTimer) return;
    renderTimer = setTimeout(() => {
      renderTimer = null;
      const node = ensureCur();
      node._body.innerHTML = '';
      node._body.appendChild(renderMD(buffer));
      scrollBottom();
    }, 70);
  };

  const statusLine = el('div', 'status-line');
  statusLine.appendChild(el('span', 'spin'));
  statusLine.appendChild(el('span', '', '正在思考…'));
  wrap.appendChild(statusLine);

  try {
    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sid: S.sid, text }),
      signal: ac.signal,
    });
    if (!resp.ok) {
      const e = await resp.json().catch(() => ({}));
      throw new Error(e.error || 'HTTP ' + resp.status);
    }

    const reader = resp.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const line = chunk.split('\n').find((l) => l.startsWith('data:'));
        if (!line) continue;
        let ev = null;
        try { ev = JSON.parse(line.slice(5).trim()); } catch (_) { continue; }
        handleEvent(ev, (t) => (statusLine.lastChild.textContent = t), () => { buffer = ''; });
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') {
      const node = ensureCur();
      node._body.innerHTML = '';
      node._body.appendChild(renderMD('⚠ ' + e.message));
    }
  } finally {
    if (renderTimer) { clearTimeout(renderTimer); renderTimer = null; }
    const node = S.cur;
    if (node && buffer.trim()) {
      node._body.innerHTML = '';
      node._body.appendChild(renderMD(buffer));
      node.appendChild(msgActions(buffer));
    }
    statusLine.remove();
    S.ac = null;
    setBusy(false);
    scrollBottom();
    refreshChats();
  }

  function handleEvent(ev, setStatus, resetBuf) {
    switch (ev.t) {
      case 'delta':
        buffer += ev.v;
        scheduleRender();
        break;
      case 'reason': {
        const node = ensureCur();
        let think = node.querySelector('.think');
        if (!think) {
          think = el('div', 'think open');
          const head = el('div', 'think-head');
          head.innerHTML = '<span class="think-chev">▶</span><span>思考中…</span>';
          think.appendChild(head);
          think.appendChild(el('div', 'think-body'));
          head.onclick = () => think.classList.toggle('open');
          node.insertBefore(think, node.firstChild);
        }
        think.querySelector('.think-body').textContent += ev.v;
        break;
      }
      case 'assistant': {
        const node = ensureCur();
        buffer = ev.text || buffer;
        node._body.innerHTML = '';
        node._body.appendChild(renderMD(buffer));
        const think = node.querySelector('.think');
        if (think) {
          think.classList.remove('open');
          think.querySelector('.think-head').innerHTML = '<span class="think-chev">▶</span><span>思考 ' + Math.max(1, Math.round((ev.ms || 0) / 1000)) + 's</span>';
        }
        setStatus('模型回复完了，接下来做事…');
        S.locked = true;
        scrollBottom();
        break;
      }
      case 'tool_start': {
        const node = curNode();
        const id = ev.id || '';
        if (node.querySelector(`.tool[data-id="${cssEsc(id)}"]`)) break;
        node.appendChild(toolCard(ev.tool, ev.summary || '', id));
        setStatus('执行 ' + ev.tool);
        scrollBottom();
        break;
      }
      case 'tool_end': {
        const node = curNode();
        const card = node.querySelector(`.tool[data-id="${cssEsc(ev.id || '')}"]`) || node.querySelector('.tool.running');
        if (card) fillTool(card, ev.ok, ev.out);
        setStatus('正在思考…');
        scrollBottom();
        break;
      }
      case 'perm':
        askPerm(ev);
        setStatus('等你确认…');
        break;
      case 'error': {
        const node = ensureCur();
        node._body.innerHTML = '';
        node._body.appendChild(renderMD('⚠ ' + ev.msg));
        break;
      }
      case 'aborted':
        setStatus('已停止');
        break;
      case 'idle':
        setStatus('就绪');
        break;
    }
  }
}

function cssEsc(s) {
  return String(s).replace(/["\\]/g, '\\$&');
}

async function refreshChats() {
  try {
    const d = await api('/api/me');
    S.sessions = d.sessions || [];
    renderChats();
  } catch (_) {}
}

/* ---------------- 权限弹窗 ---------------- */

let permCtx = null;

function askPerm(ev) {
  permCtx = ev;
  $('#perm-tool').textContent = ev.tool;
  $('#perm-summary').textContent = ev.summary || '';
  $('#perm-modal').classList.remove('hidden');
}

async function answerPerm(allow, always) {
  if (!permCtx) return;
  const ev = permCtx;
  permCtx = null;
  $('#perm-modal').classList.add('hidden');
  try {
    await api('/api/perm', {
      method: 'POST',
      body: JSON.stringify({ id: ev.id, allow, always: !!always, tool: ev.tool }),
    });
  } catch (_) {}
}

/* ---------------- 权限档 ---------------- */

function setPerm(level) {
  document.querySelectorAll('#perm button').forEach((b) => {
    b.classList.toggle('on', Number(b.dataset.level) === Number(level));
  });
}

/* ---------------- 事件绑定 ---------------- */

function autoGrow() {
  const t = $('#input');
  t.style.height = 'auto';
  t.style.height = Math.min(t.scrollHeight, 190) + 'px';
}

function bind() {
  const input = $('#input');
  input.addEventListener('input', autoGrow);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
    if (e.key === 'Escape') stop();
  });

  $('#send').onclick = send;
  $('#btn-stop').onclick = stop;
  $('#new-chat').onclick = newSession;

  document.querySelectorAll('#perm button').forEach((b) => {
    b.onclick = async () => {
      const level = Number(b.dataset.level);
      setPerm(level);
      try { await api('/api/perm-level', { method: 'POST', body: JSON.stringify({ level }) }); } catch (_) {}
    };
  });

  $('#perm-allow').onclick = () => answerPerm(true, false);
  $('#perm-always').onclick = () => answerPerm(true, true);
  $('#perm-deny').onclick = () => answerPerm(false, false);

  $('#logout').onclick = async () => {
    if (!confirm('退出后需要重新扫码授权才能用。继续？')) return;
    await api('/api/logout', { method: 'POST', body: '{}' });
    location.reload();
  };

  $('#side-open').onclick = () => $('#app').classList.add('drawer');
  $('#side-toggle').onclick = () => $('#app').classList.remove('drawer');

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#perm-modal').classList.contains('hidden')) answerPerm(false, false);
      else stop();
    }
  });
}

bind();
boot();
