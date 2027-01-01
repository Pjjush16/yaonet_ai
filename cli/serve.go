package main

// 浏览器控制台。
//
// 形态对齐 opencode：同一个本机进程既提供页面，也替页面去跟上游对话。
// 令牌只放在本进程内存里，不下发到浏览器；页面只跟 127.0.0.1 同源通信，
// 因此不存在 CORS，也不会把 AUTH 令牌暴露给页面脚本。

import (
	"context"
	"crypto/rand"
	"embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"time"

	qrcode "github.com/skip2/go-qrcode"
)

//go:embed www
var webFS embed.FS

type deviceLogin struct {
	State    string `json:"state"` // waiting | approved | expired | error
	UserCode string `json:"user_code"`
	URL      string `json:"url"`
	QR       string `json:"qr"` // data:image/png;base64,...
	Err      string `json:"err,omitempty"`
}

type webServer struct {
	cfg    *Config
	cwd    string
	secret string

	mu       sync.Mutex
	dev      *deviceLogin
	busy     bool
	allowAll map[string]bool
	perms    map[string]chan bool
}

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func webPort() int {
	if runtime.GOOS == "windows" {
		return 28894
	}
	return 49374
}

// ---------- 启动 ----------

func startWeb(cfg *Config, port int, host string, open bool) error {
	cwd, _ := os.Getwd()
	s := &webServer{
		cfg:      cfg,
		cwd:      cwd,
		secret:   randHex(16),
		allowAll: map[string]bool{},
		perms:    map[string]chan bool{},
	}
	if cfg.Token == "" {
		s.beginDevice()
	}

	if port <= 0 {
		port = webPort()
	}
	var ln net.Listener
	var err error
	for i := 0; i < 12; i++ {
		ln, err = net.Listen("tcp", fmt.Sprintf("%s:%d", host, port+i))
		if err == nil {
			port = port + i
			break
		}
	}
	if err != nil {
		return fmt.Errorf("端口都占用了：%v", err)
	}

	shown := "127.0.0.1"
	if host == "0.0.0.0" || host == "::" {
		shown = localIP()
	}
	url := fmt.Sprintf("http://%s:%d/?k=%s", shown, port, s.secret)

	fmt.Printf("\x1b[1m\x1b[38;5;79m  YAONET\x1b[0m \x1b[38;5;246m浏览器控制台\x1b[0m\n\n")
	fmt.Printf("  \x1b[38;5;246m在浏览器打开这个链接（只发给本机，别人拿到也进不来）：\x1b[0m\n")
	fmt.Printf("  \x1b[38;5;111m%s\x1b[0m\n\n", url)
	if host == "0.0.0.0" || host == "::" {
		fmt.Printf("  \x1b[38;5;215m已监听所有网卡，手机连同一个 Wi-Fi 也能打开。\x1b[0m\n\n")
	}
	printLinkQR(url)
	fmt.Printf("  \x1b[38;5;238mCtrl+C 退出\x1b[0m\n\n")

	if open {
		openBrowser(url)
	}
	return http.Serve(ln, s.routes())
}

func localIP() string {
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return "127.0.0.1"
	}
	for _, a := range addrs {
		if ipn, ok := a.(*net.IPNet); ok && !ipn.IP.IsLoopback() && ipn.IP.To4() != nil {
			return ipn.IP.String()
		}
	}
	return "127.0.0.1"
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	case "windows":
		cmd = exec.Command("cmd", "/c", "start", "", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func printLinkQR(url string) {
	q, err := qrcode.New(url, qrcode.Low)
	if err != nil {
		return
	}
	q.DisableBorder = true
	m := q.Bitmap()
	for y := 0; y < len(m); y += 2 {
		var sb strings.Builder
		sb.WriteString("  ")
		for x := 0; x < len(m[y]); x++ {
			top := m[y][x]
			bot := false
			if y+1 < len(m) {
				bot = m[y+1][x]
			}
			switch {
			case top && bot:
				sb.WriteString("█")
			case top:
				sb.WriteString("▀")
			case bot:
				sb.WriteString("▄")
			default:
				sb.WriteString(" ")
			}
		}
		fmt.Println(sb.String())
	}
	fmt.Println()
}

// ---------- 设备授权 ----------

func (s *webServer) beginDevice() {
	var dr DeviceResp
	if err := s.cfg.doJSON("POST", "/api/cli/device", map[string]any{"client": "yaonet-gui/" + runtime.GOOS}, &dr); err != nil {
		s.mu.Lock()
		s.dev = &deviceLogin{State: "error", Err: err.Error()}
		s.mu.Unlock()
		return
	}
	qr := ""
	if png, err := qrcode.Encode(dr.VerifyURL, qrcode.Medium, 320); err == nil {
		qr = "data:image/png;base64," + base64.StdEncoding.EncodeToString(png)
	}
	s.mu.Lock()
	s.dev = &deviceLogin{State: "waiting", UserCode: dr.UserCode, URL: dr.VerifyURL, QR: qr}
	s.mu.Unlock()

	go s.pollDevice(dr)
}

func (s *webServer) pollDevice(dr DeviceResp) {
	interval := dr.Interval
	if interval <= 0 {
		interval = 3
	}
	deadline := time.Now().Add(time.Duration(dr.ExpiresIn) * time.Second)
	if dr.ExpiresIn <= 0 {
		deadline = time.Now().Add(15 * time.Minute)
	}
	for time.Now().Before(deadline) {
		time.Sleep(time.Duration(interval) * time.Second)
		var pr PollResp
		err := s.cfg.doJSON("GET", "/api/cli/poll?device="+dr.DeviceCode, nil, &pr)
		if err != nil {
			continue
		}
		if pr.Status == "approved" && pr.Token != "" {
			s.cfg.Token = pr.Token
			s.cfg.UID = pr.UID
			s.cfg.Username = pr.Username
			if s.cfg.Username == "" {
				s.cfg.Username = "已登录"
			}
			_ = s.cfg.save()
			s.mu.Lock()
			s.dev = &deviceLogin{State: "approved"}
			s.mu.Unlock()
			return
		}
	}
	s.mu.Lock()
	if s.dev != nil && s.dev.State == "waiting" {
		s.dev.State = "expired"
	}
	s.mu.Unlock()
}

// ---------- 路由 ----------

func (s *webServer) routes() http.Handler {
	mux := http.NewServeMux()
	sub, _ := fs.Sub(webFS, "www")
	files := http.FileServer(http.FS(sub))

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// 一次性的 k 换 cookie，换完就从地址里抹掉
		if k := r.URL.Query().Get("k"); k != "" {
			if k != s.secret {
				http.Error(w, "链接无效", http.StatusForbidden)
				return
			}
			http.SetCookie(w, &http.Cookie{
				Name: "yc", Value: s.secret, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode,
			})
			target := r.URL.Path
			if target == "" {
				target = "/"
			}
			http.Redirect(w, r, target, http.StatusSeeOther)
			return
		}
		if !s.authed(r) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusUnauthorized)
			fmt.Fprint(w, gatePage)
			return
		}
		// 页面和静态资源都随二进制走，禁用缓存，免得升级后还拿旧样式
		w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
		files.ServeHTTP(w, r)
	})

	mux.HandleFunc("GET /api/state", s.wrap(s.apiState))
	mux.HandleFunc("GET /api/me", s.wrap(s.apiMe))
	mux.HandleFunc("POST /api/dev/restart", s.wrap(s.apiDevRestart))
	mux.HandleFunc("POST /api/logout", s.wrap(s.apiLogout))
	mux.HandleFunc("GET /api/sessions", s.wrap(s.apiSessions))
	mux.HandleFunc("POST /api/sessions", s.wrap(s.apiNewSession))
	mux.HandleFunc("GET /api/sessions/{id}", s.wrap(s.apiSession))
	mux.HandleFunc("DELETE /api/sessions/{id}", s.wrap(s.apiDeleteSession))
	mux.HandleFunc("POST /api/chat", s.wrap(s.apiChat))
	mux.HandleFunc("POST /api/perm", s.wrap(s.apiPerm))
	mux.HandleFunc("POST /api/perm-level", s.wrap(s.apiPermLevel))

	return mux
}

func (s *webServer) authed(r *http.Request) bool {
	c, err := r.Cookie("yc")
	return err == nil && c.Value == s.secret
}

func (s *webServer) wrap(h func(http.ResponseWriter, *http.Request)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.authed(r) {
			writeJSON(w, 401, map[string]any{"error": "未授权，请用启动时打印的链接打开"})
			return
		}
		h(w, r)
	}
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *webServer) apiState(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	logged := s.cfg.Token != ""
	writeJSON(w, 200, map[string]any{
		"logged_in": logged,
		"username":  s.cfg.Username,
		"device":    s.dev,
		"host":      hostName(),
		"cwd":       s.cwd,
		"version":   version,
		"os":        runtime.GOOS,
	})
}

func hostName() string {
	h, err := os.Hostname()
	if err != nil {
		return "本机"
	}
	return h
}

func (s *webServer) apiDevRestart(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	if s.dev != nil && s.dev.State == "waiting" {
		s.mu.Unlock()
		writeJSON(w, 200, map[string]any{"ok": true})
		return
	}
	s.dev = nil
	s.mu.Unlock()
	s.beginDevice()
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *webServer) apiLogout(w http.ResponseWriter, r *http.Request) {
	s.cfg.Token = ""
	s.cfg.Username = ""
	s.cfg.UID = ""
	_ = s.cfg.save()
	s.beginDevice()
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *webServer) apiMe(w http.ResponseWriter, r *http.Request) {
	list := listSessions()
	out := make([]map[string]any, 0, len(list))
	for _, x := range list {
		out = append(out, map[string]any{
			"id":      x.ID,
			"title":   x.Title,
			"created": x.Created,
			"count":   len(x.Msgs),
		})
	}
	s.mu.Lock()
	busy := s.busy
	s.mu.Unlock()
	writeJSON(w, 200, map[string]any{
		"username":   s.cfg.Username,
		"perm_level": s.cfg.PermLevel,
		"cwd":        s.cwd,
		"host":       hostName(),
		"os":         runtime.GOOS,
		"version":    version,
		"sessions":   out,
		"busy":       busy,
	})
}

func (s *webServer) apiSessions(w http.ResponseWriter, r *http.Request) {
	list := listSessions()
	out := make([]map[string]any, 0, len(list))
	for _, x := range list {
		out = append(out, map[string]any{"id": x.ID, "title": x.Title, "created": x.Created, "count": len(x.Msgs)})
	}
	writeJSON(w, 200, map[string]any{"sessions": out})
}

func (s *webServer) apiNewSession(w http.ResponseWriter, r *http.Request) {
	sess := &Session{
		ID:      fmt.Sprintf("s_%d_%s", time.Now().UnixNano()/1e6, randHex(2)),
		Title:   "新会话",
		Created: time.Now().Unix(),
	}
	saveSession(sess)
	writeJSON(w, 200, map[string]any{"id": sess.ID, "title": sess.Title})
}

func (s *webServer) apiSession(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	sess := openSession(id)
	if sess == nil {
		writeJSON(w, 404, map[string]any{"error": "会话不存在"})
		return
	}
	writeJSON(w, 200, sess)
}

func (s *webServer) apiDeleteSession(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	_ = os.Remove(sessionsPath(id))
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *webServer) apiPermLevel(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Level int `json:"level"`
	}
	_ = json.NewDecoder(r.Body).Decode(&in)
	if in.Level < 0 {
		in.Level = 0
	}
	if in.Level > 2 {
		in.Level = 2
	}
	s.cfg.PermLevel = in.Level
	_ = s.cfg.save()
	writeJSON(w, 200, map[string]any{"ok": true, "level": in.Level})
}

func (s *webServer) apiPerm(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ID     string `json:"id"`
		Allow  bool   `json:"allow"`
		Always bool   `json:"always"`
		Tool   string `json:"tool"`
	}
	_ = json.NewDecoder(r.Body).Decode(&in)
	s.mu.Lock()
	if in.Always {
		s.allowAll[in.Tool] = true
	}
	ch := s.perms[in.ID]
	delete(s.perms, in.ID)
	s.mu.Unlock()
	if ch != nil {
		select {
		case ch <- in.Allow:
		default:
		}
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

// ---------- 对话 ----------

func (s *webServer) apiChat(w http.ResponseWriter, r *http.Request) {
	var in struct {
		SID  string `json:"sid"`
		Text string `json:"text"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil || strings.TrimSpace(in.Text) == "" {
		writeJSON(w, 400, map[string]any{"error": "空消息"})
		return
	}
	sess := openSession(in.SID)
	if sess == nil {
		sess = &Session{ID: in.SID, Title: "新会话", Created: time.Now().Unix()}
	}

	s.mu.Lock()
	if s.busy {
		s.mu.Unlock()
		writeJSON(w, 409, map[string]any{"error": "上一轮还在跑"})
		return
	}
	s.busy = true
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		s.busy = false
		s.mu.Unlock()
	}()

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	fl, ok := w.(http.Flusher)
	if !ok {
		return
	}
	emit := func(v map[string]any) {
		b, _ := json.Marshal(v)
		fmt.Fprintf(w, "data: %s\n\n", b)
		fl.Flush()
	}

	// 首轮把标题定下来，免得会话列表全是「新会话」
	if len(sess.Msgs) == 0 {
		sess.Title = clipTitle(in.Text)
	}
	sess.Msgs = append(sess.Msgs, Msg{Role: "user", Content: in.Text})
	saveSession(sess)
	emit(map[string]any{"t": "user", "text": in.Text, "title": sess.Title})

	s.runAgent(r.Context(), sess, emit)
	emit(map[string]any{"t": "done"})
}

func clipTitle(s string) string {
	s = strings.TrimSpace(strings.SplitN(s, "\n", 2)[0])
	r := []rune(s)
	if len(r) > 24 {
		return string(r[:24]) + "…"
	}
	if s == "" {
		return "新会话"
	}
	return s
}

// runAgent 是 Web 版的工具循环：与终端版同一套模型调用、工具、三段权限，
// 差别只在交互——需要确认时通过 SSE 把请求推给页面，等页面点按钮。
func (s *webServer) runAgent(ctx context.Context, sess *Session, emit func(map[string]any)) {
	msgs := append([]Msg{{Role: "system", Content: sysPromptFor(s.cwd)}}, sess.Msgs...)
	started := time.Now()

	for round := 0; round < 25; round++ {
		var text, reason strings.Builder
		emit(map[string]any{"t": "round_start", "round": round})
		began := time.Now()

		full, _, calls, err := s.cfg.chatStreamCtx(ctx, msgs, toolDefs, s.cfg.Model,
			func(d string) { text.WriteString(d); emit(map[string]any{"t": "delta", "v": d}) },
			func(d string) { reason.WriteString(d); emit(map[string]any{"t": "reason", "v": d}) })
		if err != nil {
			if ctx.Err() != nil {
				emit(map[string]any{"t": "aborted"})
				saveSession(sess)
				return
			}
			m := Msg{Role: "assistant", Content: "⚠ " + err.Error()}
			sess.Msgs = append(sess.Msgs, m)
			saveSession(sess)
			emit(map[string]any{"t": "error", "msg": err.Error()})
			return
		}

		asst := Msg{Role: "assistant", Content: strings.TrimSpace(full), ToolCalls: calls}
		msgs = append(msgs, asst)
		sess.Msgs = append(sess.Msgs, asst)
		saveSession(sess)
		emit(map[string]any{
			"t": "assistant", "text": asst.Content, "tool_calls": len(calls),
			"reason": reason.String(), "ms": time.Since(began).Milliseconds(),
		})

		if len(calls) == 0 {
			emit(map[string]any{"t": "idle", "total_ms": time.Since(started).Milliseconds()})
			return
		}

		for _, c := range calls {
			name := c.Function.Name
			var args map[string]any
			_ = json.Unmarshal([]byte(c.Function.Arguments), &args)
			summary := summarizeCall(name, args)

			s.mu.Lock()
			pre := s.allowAll[name]
			s.mu.Unlock()
			ask := needAsk(s.cfg.PermLevel, name, args) && !pre

			allowed := true
			if ask {
				id := c.ID
				if id == "" {
					id = randHex(6)
				}
				ch := make(chan bool, 1)
				s.mu.Lock()
				s.perms[id] = ch
				s.mu.Unlock()
				emit(map[string]any{"t": "perm", "id": id, "tool": name, "summary": summary})

				select {
				case ok := <-ch:
					allowed = ok
				case <-ctx.Done():
					s.mu.Lock()
					delete(s.perms, id)
					s.mu.Unlock()
					emit(map[string]any{"t": "aborted"})
					saveSession(sess)
					return
				case <-time.After(5 * time.Minute):
					s.mu.Lock()
					delete(s.perms, id)
					s.mu.Unlock()
					allowed = false
				}
			}

			out := ""
			okRes := true
			emit(map[string]any{"t": "tool_start", "id": c.ID, "tool": name, "summary": summary})
			if !allowed {
				out = "用户拒绝执行这个操作。换个思路，或者先说明你想做什么再问一次。"
				okRes = false
			} else {
				res := runTool(name, args, s.cwd)
				out = res.Output
				okRes = res.OK
			}

			tm := Msg{Role: "tool", ToolCallID: c.ID, Content: out, Name: name}
			msgs = append(msgs, tm)
			sess.Msgs = append(sess.Msgs, tm)
			saveSession(sess)
			emit(map[string]any{"t": "tool_end", "id": c.ID, "tool": name, "ok": okRes, "out": out})
		}
	}

	m := Msg{Role: "assistant", Content: "（这一轮工具调用次数到上限了，先停一下。直接说下一步要做什么吧。）"}
	sess.Msgs = append(sess.Msgs, m)
	saveSession(sess)
	emit(map[string]any{"t": "assistant", "text": m.Content})
	emit(map[string]any{"t": "idle"})
}

const gatePage = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>YAONET · 需要配对链接</title>
<style>
body{margin:0;height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#e8e8ea;
font:15px/1.6 -apple-system,"Segoe UI","PingFang SC","Noto Sans CJK SC",sans-serif}
.card{max-width:420px;padding:28px 26px;border:1px solid #232326;border-radius:14px;background:#141416}
h1{font-size:16px;margin:0 0 10px;letter-spacing:.02em}
p{margin:0;color:#8b8b92;font-size:13.5px}
code{display:block;margin-top:14px;padding:10px 12px;border-radius:8px;background:#1b1b1e;
color:#6ee7a8;font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}
</style></head><body><div class="card">
<h1>需要在启动它的那台机器上打开</h1>
<p>这个控制台只认启动时打印的那条带 <code style="display:inline;padding:1px 5px">?k=</code> 的链接，防止同一局域网里的人随便进来。</p>
<p style="margin-top:12px">回到终端，复制那里打印的完整地址即可。</p>
</div></body></html>`
