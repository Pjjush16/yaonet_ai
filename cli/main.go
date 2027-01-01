package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

var version = "1.0.0"

type uiEvent struct {
	kind string // busy, delta, reason, done, err, tool, ask, status
	text string
	on   bool
}

type askReq struct {
	id      string
	tool    string
	summary string
	reply   chan bool
}

type App struct {
	mu   sync.Mutex
	cfg  *Config
	scr  *Screen
	sess *Session
	cwd  string

	input    []rune
	cursor   int
	scroll   int
	busy     bool
	status   string
	spin     int
	stream   string
	reason   string
	ask      *askReq
	allowAll map[string]bool

	keyCh chan string
	evCh  chan uiEvent
	askCh chan *askReq

	dirty  bool
	quit   bool
	expand bool
	histI  int
	hist   []string
}

func newApp(cfg *Config, sess *Session, cwd string) *App {
	a := &App{
		cfg:      cfg,
		scr:      newScreen(),
		sess:     sess,
		cwd:      cwd,
		allowAll: map[string]bool{},
		keyCh:    make(chan string, 64),
		evCh:     make(chan uiEvent, 512),
		askCh:    make(chan *askReq, 4),
		dirty:    true,
		status:   "就绪",
	}
	return a
}

// ---------- 键盘 ----------

func readKeys(ch chan<- string) {
	buf := make([]byte, 512)
	for {
		n, err := os.Stdin.Read(buf)
		if n > 0 {
			s := string(buf[:n])
			if n > 1 && !strings.Contains(s, "\x1b") {
				ch <- "paste\x00" + s
			} else {
				for _, k := range splitKeys(s) {
					ch <- k
				}
			}
		}
		if err != nil {
			ch <- "ctrl-d"
			return
		}
	}
}

func splitKeys(s string) []string {
	var out []string
	i := 0
	for i < len(s) {
		if s[i] == 0x1b {
			// 转义序列
			if i+2 < len(s) && s[i+1] == '[' {
				j := i + 2
				for j < len(s) && (s[j] >= '0' && s[j] <= '9' || s[j] == ';') {
					j++
				}
				if j < len(s) {
					j++
				}
				out = append(out, "key\x00"+s[i:j])
				i = j
				continue
			}
			out = append(out, "key\x00"+s[i:i+1])
			i++
			continue
		}
		b := s[i]
		if b == '\r' || b == '\n' {
			out = append(out, "enter")
			i++
			continue
		}
		if b == 0x7f || b == 0x08 {
			out = append(out, "backspace")
			i++
			continue
		}
		if b < 32 {
			out = append(out, fmt.Sprintf("ctrl-%c", b+'a'-1))
			i++
			continue
		}
		// UTF-8 字符
		_, size := decodeRune(s[i:])
		if size <= 0 {
			size = 1
		}
		out = append(out, "char\x00"+s[i:i+size])
		i += size
	}
	return out
}

func decodeRune(s string) (rune, int) {
	for _, r := range s {
		n := len(string(r))
		return r, n
	}
	return 0, 0
}

// ---------- 发送与代理循环 ----------

func (a *App) send(text string) {
	text = strings.TrimSpace(text)
	if text == "" {
		return
	}
	if strings.HasPrefix(text, "/") {
		a.slash(text)
		return
	}
	a.mu.Lock()
	a.sess.Msgs = append(a.sess.Msgs, Msg{Role: "user", Content: text})
	a.hist = append(a.hist, text)
	a.histI = len(a.hist)
	a.busy = true
	a.status = "正在思考…"
	a.stream = ""
	a.reason = ""
	a.scroll = 0
	msgs := append([]Msg{}, a.sess.Msgs...)
	sess := a.sess
	a.mu.Unlock()
	a.dirty = true
	if isDemo() {
		go a.demoAgent(text)
		return
	}
	go a.runAgent(msgs, sess)
}

func sysPromptFor(cwd string) string {
	return fmt.Sprintf("你是 YAONET CLI，运行在用户的 %s 机器上，工作目录是 %s。\n"+
		"你可以通过工具直接读写这台电脑上的文件、执行命令，工具在本地跑，结果会回到你这里。\n"+
		"工作方式：\n"+
		"- 动手前先 read_file 或 list_dir 看清楚现状，不要猜文件内容。\n"+
		"- 改文件用 edit_file 做精确替换，整个重写才用 write_file。\n"+
		"- 命令保持简短、非交互，别跑需要人盯着的程序。\n"+
		"- 一次做一件事，做完用一两句话说明改了什么、结果如何。\n"+
		"- 不确定就先查，不要编造文件路径或命令输出。\n"+
		"回答用中文，简洁直接，不要客套。",
		runtime.GOOS, cwd)
}

func (a *App) sysPrompt() string { return sysPromptFor(a.cwd) }

func (a *App) runAgent(msgs []Msg, sess *Session) {
	defer func() {
		a.mu.Lock()
		a.busy = false
		a.status = "就绪"
		a.mu.Unlock()
		a.dirty = true
		a.evCh <- uiEvent{kind: "refresh"}
	}()

	msgs = append([]Msg{{Role: "system", Content: a.sysPrompt()}}, msgs...)
	for round := 0; round < 25; round++ {
		a.mu.Lock()
		a.stream = ""
		a.reason = ""
		a.mu.Unlock()
		a.dirty = true

		text, _, calls, err := a.cfg.chatStream(msgs, toolDefs, a.cfg.Model,
			func(d string) {
				a.mu.Lock()
				a.stream += d
				a.mu.Unlock()
				a.dirty = true
			},
			func(d string) {
				a.mu.Lock()
				a.reason += d
				a.mu.Unlock()
				a.dirty = true
			})
		if err != nil {
			a.mu.Lock()
			a.sess.Msgs = append(a.sess.Msgs, Msg{Role: "assistant", Content: "⚠ " + err.Error()})
			a.stream = ""
			a.mu.Unlock()
			saveSession(a.sess)
			a.dirty = true
			return
		}

		asst := Msg{Role: "assistant", Content: strings.TrimSpace(text), ToolCalls: calls}
		msgs = append(msgs, asst)
		a.mu.Lock()
		a.sess.Msgs = append(a.sess.Msgs, asst)
		a.stream = ""
		a.reason = ""
		a.mu.Unlock()
		a.dirty = true

		if len(calls) == 0 {
			saveSession(a.sess)
			return
		}

		for _, c := range calls {
			name := c.Function.Name
			var args map[string]any
			_ = json.Unmarshal([]byte(c.Function.Arguments), &args)
			summary := summarizeCall(name, args)

			ask := needAsk(a.cfg.PermLevel, name, args)
			a.mu.Lock()
			if a.allowAll[name] {
				ask = false
			}
			a.mu.Unlock()

			out := ""
			ok := true
			if ask {
				req := &askReq{id: c.ID, tool: name, summary: summary, reply: make(chan bool, 1)}
				a.askCh <- req
				a.dirty = true
				yes := <-req.reply
				a.mu.Lock()
				a.ask = nil
				a.mu.Unlock()
				if !yes {
					out = "用户拒绝执行这个操作。换个思路，或者先说明你想做什么再问一次。"
					ok = false
				}
			}
			if ok {
				a.mu.Lock()
				a.status = "执行 " + name
				a.mu.Unlock()
				a.dirty = true
				res := runTool(name, args, a.cwd)
				out = res.Output
				ok = res.OK
				a.mu.Lock()
				a.status = "正在思考…"
				a.mu.Unlock()
				a.dirty = true
			}

			tm := Msg{Role: "tool", ToolCallID: c.ID, Content: out, Name: name}
			msgs = append(msgs, tm)
			a.mu.Lock()
			a.sess.Msgs = append(a.sess.Msgs, tm)
			a.mu.Unlock()
			a.dirty = true
		}
		saveSession(a.sess)
	}
	a.mu.Lock()
	a.sess.Msgs = append(a.sess.Msgs, Msg{Role: "assistant", Content: "（这一轮工具调用次数到上限了，先停一下。直接说下一步要做什么吧。）"})
	a.mu.Unlock()
	saveSession(a.sess)
}

func summarizeCall(name string, args map[string]any) string {
	switch name {
	case "run_shell":
		s, _ := args["command"].(string)
		if len(s) > 120 {
			s = s[:120] + "…"
		}
		return s
	case "read_file", "list_dir", "write_file", "edit_file":
		s, _ := args["path"].(string)
		return s
	case "glob":
		s, _ := args["pattern"].(string)
		return s
	case "grep":
		p, _ := args["pattern"].(string)
		d, _ := args["path"].(string)
		return p + "  " + d
	}
	b, _ := json.Marshal(args)
	s := string(b)
	if len(s) > 100 {
		s = s[:100] + "…"
	}
	return s
}

// ---------- 斜杠命令 ----------

func (a *App) slash(cmd string) {
	fields := strings.Fields(cmd)
	head := fields[0]
	switch head {
	case "/exit", "/quit", "/q":
		a.quit = true
	case "/new":
		s := &Session{ID: fmt.Sprintf("s_%d", time.Now().Unix()), Title: "新会话", Created: time.Now().Unix()}
		a.mu.Lock()
		a.sess = s
		a.scroll = 0
		a.mu.Unlock()
		a.cfg.SessionID = s.ID
		_ = a.cfg.save()
		saveSession(s)
		a.status = "已新建会话"
	case "/perm":
		a.cfg.PermLevel = (a.cfg.PermLevel + 1) % 3
		_ = a.cfg.save()
		a.status = "权限：" + permNames[a.cfg.PermLevel]
	case "/perm0":
		a.cfg.PermLevel = 0
		_ = a.cfg.save()
		a.status = "权限：" + permNames[0]
	case "/perm1":
		a.cfg.PermLevel = 1
		_ = a.cfg.save()
		a.status = "权限：" + permNames[1]
	case "/perm2":
		a.cfg.PermLevel = 2
		_ = a.cfg.save()
		a.status = "权限：" + permNames[2]
	case "/model":
		if len(fields) > 1 {
			a.cfg.Model = fields[1]
			_ = a.cfg.save()
			a.status = "模型已设为 " + fields[1]
		} else {
			a.status = "当前模型：" + a.cfg.Model
		}
	case "/login":
		a.quit = true
		a.mu.Lock()
		a.status = "请重新运行 yaonet login"
		a.mu.Unlock()
	case "/help":
		a.mu.Lock()
		a.sess.Msgs = append(a.sess.Msgs, Msg{Role: "assistant", Content: helpText})
		a.mu.Unlock()
	default:
		a.status = "未知命令：" + head
	}
	a.dirty = true
}

const helpText = "/new 新会话　/perm 切换权限档（严格 → 危险才问 → 全放行）　/model <名字> 换模型　/help 帮助　/exit 退出\n" +
	"快捷键：Ctrl+P 切权限、Ctrl+O 展开工具输出、PgUp/PgDn 翻页、Ctrl+C 中断、Ctrl+D 退出"

// ---------- 渲染 ----------

func (a *App) build() []Line {
	a.mu.Lock()
	defer a.mu.Unlock()
	w := a.scr.w - 1
	if w < 20 {
		w = 20
	}

	var lines []Line
	// 顶栏
	perm := permNames[a.cfg.PermLevel]
	permStyle := cDim
	if a.cfg.PermLevel == 2 {
		permStyle = cWarn
	}
	left := []Span{st(" ● YAONET ", cBold+";"+cMain), st(filepath.Base(a.cwd), cDim)}
	right := []Span{st(perm, permStyle), st("  "+a.cfg.Username, cFaint)}
	lw := 0
	for _, s := range left {
		lw += strWidth(s.T)
	}
	rw := 0
	for _, s := range right {
		rw += strWidth(s.T)
	}
	pad := w - lw - rw
	if pad < 1 {
		pad = 1
	}
	top := append(append([]Span{}, left...), st(strings.Repeat(" ", pad), ""))
	top = append(top, right...)
	lines = append(lines, Line(top))
	lines = append(lines, wrapLine(Line{st(strings.Repeat("─", w), cFaint)}, w)...)

	// 消息
	var body []Line
	for _, m := range a.sess.Msgs {
		switch m.Role {
		case "user":
			body = append(body, Line{})
			for i, part := range splitLines(m.Content) {
				prefix := "   "
				if i == 0 {
					prefix = " › "
				}
				body = append(body, wrapLine(Line{st(prefix, cMain), st(part, cBold+";"+cText)}, w)...)
			}
		case "assistant":
			if strings.TrimSpace(m.Content) == "" && len(m.ToolCalls) == 0 {
				continue
			}
			body = append(body, Line{})
			for _, l := range renderText(m.Content, w) {
				body = append(body, l)
			}
			for _, c := range m.ToolCalls {
				var args map[string]any
				_ = json.Unmarshal([]byte(c.Function.Arguments), &args)
				body = append(body, wrapLine(Line{
					st("   ⏺ ", cDim), st(c.Function.Name, cText), st("  "+summarizeCall(c.Function.Name, args), cDim),
				}, w)...)
			}
		case "tool":
			out := m.Content
			nl := strings.Split(out, "\n")
			lim := 3
			if a.expand {
				lim = 40
			}
			if len(nl) < lim {
				lim = len(nl)
			}
			for i := 0; i < lim; i++ {
				t := nl[i]
				if strWidth(t) > w-6 {
					t = clipW(t, w-6)
				}
				body = append(body, Line{st("     │ ", cFaint), st(t, cDim)})
			}
			if len(nl) > lim {
				body = append(body, Line{st(fmt.Sprintf("     │ … %d 行（Ctrl+O 展开）", len(nl)-lim), cFaint)})
			}
		}
	}

	// 流式中的尾巴
	if a.busy {
		if a.reason != "" {
			rs := a.reason
			if len(strings.Split(rs, "\n")) > 3 {
				rl := strings.Split(rs, "\n")
				rs = strings.Join(rl[len(rl)-3:], "\n")
			}
			for _, l := range renderText(rs, w) {
				body = append(body, l)
			}
		}
		if a.stream != "" {
			if strings.TrimSpace(a.reason) == "" {
				body = append(body, Line{})
			}
			for _, l := range renderText(a.stream, w) {
				body = append(body, l)
			}
		} else {
			sp := spinner(a.spin)
			body = append(body, wrapLine(Line{st("   "+sp+" "+a.status, cWarn)}, w)...)
		}
	}

	// 空态
	if len(body) == 0 {
		body = append(body,
			Line{},
			Line{st("  直接说你要做什么，我会在这台机器上动手。", cDim)},
			Line{},
			Line{st("  /help 看命令 · Ctrl+P 切权限档 · Ctrl+D 退出", cFaint)},
		)
	}

	// 输入框
	inputLines := wrapLine(Line{st(" › ", cMain), Span{string(a.input), cText}}, w)
	ih := len(inputLines)
	if ih > 6 {
		inputLines = inputLines[ih-6:]
		ih = 6
	}
	// 光标
	cur := cursorPos(a.input, a.cursor, w-3)
	if cur.line < len(inputLines) {
		// 简化：在最后一行尾插反色块
	}
	if len(inputLines) == 0 {
		inputLines = []Line{{st(" › ", cMain), Span{" ", "7"}}}
	} else {
		inputLines[len(inputLines)-1] = append(inputLines[len(inputLines)-1], Span{" ", "7"})
	}

	// 组合：顶栏 + 分隔 + body + 输入 + 状态
	avail := a.scr.h - 1 - 2 - ih - 1
	if avail < 1 {
		avail = 1
	}
	maxScroll := len(body) - avail
	if maxScroll < 0 {
		maxScroll = 0
	}
	if a.scroll > maxScroll {
		a.scroll = maxScroll
	}
	if a.scroll < 0 {
		a.scroll = 0
	}
	end := len(body) - a.scroll
	start := end - avail
	if start < 0 {
		start = 0
	}
	if end < 0 {
		end = 0
	}

	lines = append(lines, body[start:end]...)
	for i := len(body[start:end]); i < avail; i++ {
		lines = append(lines, Line{})
	}
	lines = append(lines, inputLines...)

	// 状态栏
	if a.ask != nil {
		lines = append(lines, wrapLine(Line{
			st(" ⚠ 允许执行 ", cWarn), st(a.ask.tool+" ", cBold+";"+cText), st(a.ask.summary+" ", cDim),
			st("[y] 允许  [n] 拒绝  [a] 本会话都用", cWarn),
		}, w)...)
	} else {
		hint := " Enter 发送 · Ctrl+C 中断 · Ctrl+P 权限 · Ctrl+O 展开"
		if a.busy {
			hint = " 生成中… Ctrl+C 中断"
		}
		st1 := cFaint
		lines = append(lines, Line{st(hint, st1), st("  "+a.status, cFaint)})
	}
	return lines
}

func clipW(s string, w int) string {
	var sb strings.Builder
	cw := 0
	for _, r := range s {
		rw := runeWidth(r)
		if cw+rw > w {
			sb.WriteString("…")
			break
		}
		sb.WriteRune(r)
		cw += rw
	}
	return sb.String()
}

type pos struct{ line, col int }

func cursorPos(input []rune, cur, width int) pos {
	return pos{0, 0}
}

func spinner(i int) string {
	f := []string{"⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"}
	return f[i%len(f)]
}

func splitLines(s string) []string {
	return strings.Split(strings.ReplaceAll(s, "\r\n", "\n"), "\n")
}

// renderText 极简 markdown：代码块、行内代码、粗体、列表
func renderText(s string, w int) []Line {
	var out []Line
	inFence := false
	for _, raw := range splitLines(s) {
		t := strings.TrimRight(raw, "\r")
		if strings.HasPrefix(strings.TrimSpace(t), "```") {
			inFence = !inFence
			continue
		}
		if inFence {
			out = append(out, wrapLine(Line{st("   "+t, cBlue)}, w)...)
			continue
		}
		if strings.TrimSpace(t) == "" {
			out = append(out, Line{})
			continue
		}
		out = append(out, wrapLine(inline(t), w)...)
	}
	return out
}

func inline(s string) Line {
	var spans Line
	rest := s
	for len(rest) > 0 {
		i := strings.Index(rest, "**")
		j := strings.Index(rest, "`")
		pick := func(a, b int) int {
			if a < 0 {
				return b
			}
			if b < 0 {
				return a
			}
			if a < b {
				return a
			}
			return b
		}
		k := pick(i, j)
		if k < 0 {
			spans = append(spans, st(rest, cText))
			break
		}
		if k > 0 {
			spans = append(spans, st(rest[:k], cText))
		}
		if k == i {
			end := strings.Index(rest[k+2:], "**")
			if end < 0 {
				spans = append(spans, st(rest[k:], cText))
				break
			}
			spans = append(spans, st(rest[k+2:k+2+end], cBold+";"+cText))
			rest = rest[k+2+end+2:]
			continue
		}
		end := strings.Index(rest[k+1:], "`")
		if end < 0 {
			spans = append(spans, st(rest[k:], cText))
			break
		}
		spans = append(spans, st(rest[k+1:k+1+end], cBlue))
		rest = rest[k+1+end+1:]
	}
	if len(spans) == 0 {
		spans = append(spans, st(s, cText))
	}
	return spans
}

// ---------- 主循环 ----------

func (a *App) render() {
	lines := a.build()
	top := 0
	draw(a.scr, lines, top)
	a.dirty = false
}

func (a *App) run() int {
	restore, err := makeRaw()
	if err != nil {
		fmt.Fprintln(os.Stderr, "无法进入终端原始模式：", err)
		return 1
	}
	defer restore()
	enterAlt()
	defer exitAlt()

	go readKeys(a.keyCh)

	ticker := time.NewTicker(33 * time.Millisecond)
	defer ticker.Stop()

	// 消费后台事件
	go func() {
		for ev := range a.evCh {
			switch ev.kind {
			case "refresh":
				a.dirty = true
			}
		}
	}()

	a.render()
	for !a.quit {
		select {
		case k := <-a.keyCh:
			a.handleKey(k)
		case req := <-a.askCh:
			a.mu.Lock()
			a.ask = req
			a.mu.Unlock()
			a.dirty = true
		case <-ticker.C:
			a.scr.resize()
			a.mu.Lock()
			if a.busy {
				a.spin++
				a.dirty = true
			}
			a.mu.Unlock()
			if a.dirty {
				a.render()
			}
		}
		if a.dirty {
			a.render()
		}
	}
	return 0
}

func (a *App) handleKey(k string) {
	if a.ask != nil {
		switch {
		case k == "char\x00y" || k == "char\x00Y" || k == "enter":
			a.ask.reply <- true
			a.dirty = true
			return
		case k == "char\x00n" || k == "char\x00N":
			a.ask.reply <- false
			a.dirty = true
			return
		case k == "char\x00a" || k == "char\x00A":
			a.mu.Lock()
			a.allowAll[a.ask.tool] = true
			a.mu.Unlock()
			a.ask.reply <- true
			a.dirty = true
			return
		}
		return
	}

	switch {
	case k == "enter":
		a.mu.Lock()
		text := string(a.input)
		a.input = nil
		a.cursor = 0
		a.mu.Unlock()
		a.send(text)
	case k == "backspace":
		a.mu.Lock()
		if a.cursor > 0 && len(a.input) > 0 {
			a.input = append(a.input[:a.cursor-1], a.input[a.cursor:]...)
			a.cursor--
		}
		a.mu.Unlock()
		a.dirty = true
	case k == "ctrl-c":
		a.mu.Lock()
		busy := a.busy
		a.mu.Unlock()
		if busy {
			a.mu.Lock()
			a.status = "已中断"
			a.busy = false
			a.mu.Unlock()
		} else {
			a.mu.Lock()
			if len(a.input) > 0 {
				a.input = nil
				a.cursor = 0
			} else {
				a.quit = true
			}
			a.mu.Unlock()
		}
		a.dirty = true
	case k == "ctrl-d":
		a.quit = true
	case k == "ctrl-p":
		a.cfg.PermLevel = (a.cfg.PermLevel + 1) % 3
		_ = a.cfg.save()
		a.mu.Lock()
		a.status = "权限：" + permNames[a.cfg.PermLevel]
		a.mu.Unlock()
		a.dirty = true
	case k == "ctrl-o":
		a.expand = !a.expand
		a.dirty = true
	case k == "ctrl-l":
		fmt.Print("\x1b[2J")
		a.dirty = true
	case k == "key\x00\x1b[A":
		a.mu.Lock()
		if a.histI > 0 {
			a.histI--
			a.input = []rune(a.hist[a.histI])
			a.cursor = len(a.input)
		}
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[B":
		a.mu.Lock()
		if a.histI < len(a.hist)-1 {
			a.histI++
			a.input = []rune(a.hist[a.histI])
		} else {
			a.histI = len(a.hist)
			a.input = nil
		}
		a.cursor = len(a.input)
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[C":
		a.mu.Lock()
		if a.cursor < len(a.input) {
			a.cursor++
		}
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[D":
		a.mu.Lock()
		if a.cursor > 0 {
			a.cursor--
		}
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[5~":
		a.mu.Lock()
		a.scroll += 8
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[6~":
		a.mu.Lock()
		a.scroll -= 8
		if a.scroll < 0 {
			a.scroll = 0
		}
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[H":
		a.mu.Lock()
		a.cursor = 0
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[F":
		a.mu.Lock()
		a.cursor = len(a.input)
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b[3~":
		a.mu.Lock()
		if a.cursor < len(a.input) {
			a.input = append(a.input[:a.cursor], a.input[a.cursor+1:]...)
		}
		a.mu.Unlock()
		a.dirty = true
	case k == "key\x00\x1b":
		a.mu.Lock()
		a.input = nil
		a.cursor = 0
		a.mu.Unlock()
		a.dirty = true
	case strings.HasPrefix(k, "paste\x00"):
		s := strings.TrimPrefix(k, "paste\x00")
		a.mu.Lock()
		for _, r := range s {
			if r == '\r' {
				continue
			}
			a.input = append(a.input, r)
		}
		a.cursor = len(a.input)
		a.mu.Unlock()
		a.dirty = true
	case strings.HasPrefix(k, "char\x00"):
		s := strings.TrimPrefix(k, "char\x00")
		a.mu.Lock()
		ins := []rune(s)
		tail := append([]rune{}, a.input[a.cursor:]...)
		a.input = append(a.input[:a.cursor], ins...)
		a.input = append(a.input, tail...)
		a.cursor += len(ins)
		a.mu.Unlock()
		a.dirty = true
	}
}

// ---------- 入口 ----------

func main() {
	args := os.Args[1:]
	cfg := loadConfig()

	tui := false
	port := 0
	host := "127.0.0.1"
	open := true

	for i := 0; i < len(args); i++ {
		switch args[i] {
		case "--version", "-v":
			fmt.Println("yaonet-cli", version)
			return
		case "login":
			if err := login(cfg); err != nil {
				fmt.Fprintln(os.Stderr, "\x1b[38;5;203m"+err.Error()+"\x1b[0m")
				os.Exit(1)
			}
			return
		case "logout":
			cfg.Token = ""
			cfg.Username = ""
			_ = cfg.save()
			fmt.Println("已退出登录")
			return
		case "--base":
			if i+1 < len(args) {
				cfg.Base = strings.TrimRight(args[i+1], "/")
			}
			i++
		case "--model":
			if i+1 < len(args) {
				cfg.Model = args[i+1]
				_ = cfg.save()
			}
			i++
		case "--tui":
			tui = true
		case "--port":
			if i+1 < len(args) {
				if n, err := strconv.Atoi(args[i+1]); err == nil {
					port = n
				}
			}
			i++
		case "--host":
			if i+1 < len(args) {
				host = args[i+1]
			}
			i++
		case "--no-open":
			open = false
		case "--yolo":
			cfg.PermLevel = 2
			_ = cfg.save()
		case "--help", "-h":
			fmt.Println("用法：yaonet [--tui] [login|logout] [--port 端口] [--host 地址] [--no-open] [-v]\n  直接运行   启动浏览器控制台，并自动打开页面\n  --tui      不开浏览器，用终端界面\n  --host 0.0.0.0  允许同一 Wi-Fi 下的手机访问\n  login      扫码授权这台设备\n  logout     清除本地令牌")
			return
		}
	}

	if !tui {
		if err := startWeb(cfg, port, host, open); err != nil {
			fmt.Fprintln(os.Stderr, "\x1b[38;5;203m"+err.Error()+"\x1b[0m")
			os.Exit(1)
		}
		return
	}

	if isDemo() {
		cwd, _ := os.Getwd()
		a := newApp(cfg, demoSession(), cwd)
		os.Exit(a.run())
	}

	if cfg.Token == "" {
		fmt.Println("\x1b[38;5;246m还没有登录。\x1b[0m")
		if err := login(cfg); err != nil {
			fmt.Fprintln(os.Stderr, "\x1b[38;5;203m"+err.Error()+"\x1b[0m")
			os.Exit(1)
		}
	}

	cwd, _ := os.Getwd()

	var sess *Session
	if cfg.SessionID != "" {
		sess = openSession(cfg.SessionID)
	}
	if sess == nil {
		for _, s := range listSessions() {
			sess = s
			break
		}
	}
	if sess == nil {
		sess = &Session{ID: fmt.Sprintf("s_%d", time.Now().Unix()), Title: "新会话", Created: time.Now().Unix()}
	}
	cfg.SessionID = sess.ID
	_ = cfg.save()

	a := newApp(cfg, sess, cwd)
	os.Exit(a.run())
}
