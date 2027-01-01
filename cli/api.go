package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

const (
	defaultBase = "https://ai.yaonet.de5.net"
	appName     = "yaonet"
)

// ---------- 配置 ----------

type Config struct {
	Base      string `json:"base"`
	Token     string `json:"token"`
	Username  string `json:"username"`
	UID       string `json:"uid"`
	Model     string `json:"model"`
	PermLevel int    `json:"perm_level"` // 0 严格 1 危险才问 2 全放行
	SessionID string `json:"session_id"`
}

func configDir() string {
	home, err := os.UserHomeDir()
	if err != nil {
		home = "."
	}
	return filepath.Join(home, "."+appName)
}

func configPath() string { return filepath.Join(configDir(), "cli.json") }

func loadConfig() *Config {
	c := &Config{Base: defaultBase, PermLevel: 1}
	b, err := os.ReadFile(configPath())
	if err == nil {
		_ = json.Unmarshal(b, c)
	}
	if c.Base == "" {
		c.Base = defaultBase
	}
	c.Base = strings.TrimRight(c.Base, "/")
	return c
}

func (c *Config) save() error {
	if err := os.MkdirAll(configDir(), 0o700); err != nil {
		return err
	}
	b, _ := json.MarshalIndent(c, "", "  ")
	return os.WriteFile(configPath(), b, 0o600)
}

// ---------- 消息结构 ----------

type ToolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

type Msg struct {
	Role       string     `json:"role"`
	Content    string     `json:"content"`
	ToolCalls  []ToolCall `json:"tool_calls,omitempty"`
	ToolCallID string     `json:"tool_call_id,omitempty"`
	Name       string     `json:"-"`
}

// ---------- SSE 事件 ----------

type Event struct {
	Delta     string     `json:"delta"`
	Reasoning string     `json:"reasoning"`
	Ping      bool       `json:"ping"`
	Done      bool       `json:"done"`
	Text      string     `json:"text"`
	ToolCalls []ToolCall `json:"tool_calls"`
	Error     string     `json:"error"`
	Model     string     `json:"model"`
}

// ---------- HTTP ----------

var httpClient = &http.Client{Timeout: 0}

func (c *Config) req(method, path string, body any) (*http.Request, error) {
	var rdr io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		rdr = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, c.Base+path, rdr)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "yaonet-cli/1.0 ("+runtime.GOOS+"/"+runtime.GOARCH+")")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
	}
	return req, nil
}

func (c *Config) doJSON(method, path string, body any, out any) error {
	req, err := c.req(method, path, body)
	if err != nil {
		return err
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("连不上服务器：%v", err)
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return err
	}
	if resp.StatusCode == 401 {
		return errors.New("登录已失效，请重新运行 yaonet login")
	}
	if resp.StatusCode >= 400 {
		var e struct {
			Error string `json:"error"`
		}
		if json.Unmarshal(data, &e) == nil && e.Error != "" {
			return errors.New(e.Error)
		}
		return fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	if out != nil {
		if err := json.Unmarshal(data, out); err != nil {
			return err
		}
	}
	return nil
}

// ---------- 登录 ----------

type DeviceResp struct {
	DeviceCode string `json:"device_code"`
	UserCode   string `json:"user_code"`
	VerifyURL  string `json:"verify_url"`
	Interval   int    `json:"interval"`
	ExpiresIn  int    `json:"expires_in"`
}

type PollResp struct {
	Status   string `json:"status"`
	Token    string `json:"token"`
	Username string `json:"username"`
	UID      string `json:"uid"`
}

func login(cfg *Config) error {
	var dr DeviceResp
	if err := cfg.doJSON("POST", "/api/cli/device", map[string]any{
		"client": "yaonet-cli/" + runtime.GOOS,
	}, &dr); err != nil {
		return err
	}
	hostname, _ := os.Hostname()

	// 终端二维码 + 短码兜底，同屏展示
	showQR(dr.VerifyURL, dr.UserCode, hostname)

	interval := dr.Interval
	if interval <= 0 {
		interval = 3
	}
	deadline := time.Now().Add(time.Duration(dr.ExpiresIn) * time.Second)
	for time.Now().Before(deadline) {
		time.Sleep(time.Duration(interval) * time.Second)
		var pr PollResp
		if err := cfg.doJSON("GET", "/api/cli/poll?device="+dr.DeviceCode, nil, &pr); err != nil {
			fmt.Printf("\r  \x1b[31m轮询失败：%v\x1b[0m\n", err)
			continue
		}
		switch pr.Status {
		case "approved":
			cfg.Token = pr.Token
			cfg.Username = pr.Username
			cfg.UID = pr.UID
			if err := cfg.save(); err != nil {
				return err
			}
			fmt.Printf("\r  \x1b[32m✓ 已授权，欢迎 %s\x1b[0m\x1b[K\n", pr.Username)
			fmt.Printf("  令牌已保存到 %s（30 天有效）\n\n", configPath())
			return nil
		case "consumed":
			return errors.New("这个设备码已经被用过了，请重新登录")
		case "expired":
			return errors.New("授权超时，请重新运行 yaonet login")
		case "unknown":
			return errors.New("设备码不存在，请重新登录")
		}
		fmt.Print(".")
	}
	fmt.Println()
	return errors.New("授权超时，请重新运行 yaonet login")
}

// ---------- 会话持久化（本地） ----------

type Session struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Created int64  `json:"created"`
	Msgs    []Msg  `json:"msgs"`
}

func sessionsDir() string { return filepath.Join(configDir(), "sessions") }

func sessionsPath(id string) string { return filepath.Join(sessionsDir(), id+".json") }

func saveSession(s *Session) {
	_ = os.MkdirAll(sessionsDir(), 0o700)
	b, _ := json.Marshal(s)
	_ = os.WriteFile(filepath.Join(sessionsDir(), s.ID+".json"), b, 0o600)
}

func openSession(id string) *Session {
	b, err := os.ReadFile(filepath.Join(sessionsDir(), id+".json"))
	if err != nil {
		return nil
	}
	var s Session
	if json.Unmarshal(b, &s) != nil {
		return nil
	}
	return &s
}

func listSessions() []*Session {
	ents, err := os.ReadDir(sessionsDir())
	if err != nil {
		return nil
	}
	var out []*Session
	for _, e := range ents {
		if !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		id := strings.TrimSuffix(e.Name(), ".json")
		if s := openSession(id); s != nil {
			out = append(out, s)
		}
	}
	for i := 0; i < len(out); i++ {
		for j := i + 1; j < len(out); j++ {
			if out[j].Created > out[i].Created {
				out[i], out[j] = out[j], out[i]
			}
		}
	}
	return out
}

// ---------- 流式对话 ----------

// chatStream 发起一轮模型调用，回调增量文本
func (c *Config) chatStream(msgs []Msg, tools []ToolDef, model string, onDelta, onReason func(string)) (string, string, []ToolCall, error) {
	return c.chatStreamCtx(context.Background(), msgs, tools, model, onDelta, onReason)
}

// chatStreamCtx 带 context：浏览器端点“停止”时能立刻掐掉上游请求
func (c *Config) chatStreamCtx(ctx context.Context, msgs []Msg, tools []ToolDef, model string, onDelta, onReason func(string)) (string, string, []ToolCall, error) {
	clean := make([]map[string]any, 0, len(msgs))
	for _, m := range msgs {
		o := map[string]any{"role": m.Role, "content": m.Content}
		if len(m.ToolCalls) > 0 {
			o["tool_calls"] = m.ToolCalls
		}
		if m.ToolCallID != "" {
			o["tool_call_id"] = m.ToolCallID
		}
		clean = append(clean, o)
	}
	body := map[string]any{"messages": clean, "model": model}
	if len(tools) > 0 {
		body["tools"] = tools
	}
	req, err := c.req("POST", "/api/cli/chat", body)
	if err != nil {
		return "", "", nil, err
	}
	req = req.WithContext(ctx)
	resp, err := httpClient.Do(req)
	if err != nil {
		return "", "", nil, fmt.Errorf("连不上服务器：%v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode == 401 {
		return "", "", nil, errors.New("登录已失效，请重新运行 yaonet login")
	}
	if resp.StatusCode >= 400 {
		data, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		var e struct {
			Error string `json:"error"`
			Hint  string `json:"hint"`
		}
		if json.Unmarshal(data, &e) == nil && e.Error != "" {
			if e.Hint != "" {
				return "", "", nil, fmt.Errorf("%s（%s）", e.Error, e.Hint)
			}
			return "", "", nil, errors.New(e.Error)
		}
		return "", "", nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}

	var full, reason strings.Builder
	var calls []ToolCall
	sc := bufio.NewReaderSize(resp.Body, 64<<10)
	for {
		line, err := sc.ReadString('\n')
		if len(line) > 0 {
			line = strings.TrimRight(line, "\r\n")
			if strings.HasPrefix(line, "data:") {
				p := strings.TrimSpace(line[5:])
				if p == "[DONE]" {
					return full.String(), reason.String(), calls, nil
				}
				if p != "" {
					var ev Event
					if json.Unmarshal([]byte(p), &ev) == nil {
						if ev.Error != "" {
							return full.String(), reason.String(), calls, errors.New(ev.Error)
						}
						if ev.Delta != "" {
							full.WriteString(ev.Delta)
							onDelta(ev.Delta)
						}
						if ev.Reasoning != "" {
							reason.WriteString(ev.Reasoning)
							onReason(ev.Reasoning)
						}
						if ev.Done {
							calls = ev.ToolCalls
						}
					}
				}
			}
		}
		if err != nil {
			if err == io.EOF {
				return full.String(), reason.String(), calls, nil
			}
			return full.String(), reason.String(), calls, err
		}
	}
}
