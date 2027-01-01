package main

import (
	"os"
	"strings"
	"time"
)

func isDemo() bool { return os.Getenv("YAONET_DEMO") == "1" }

// demoSession 造一段带工具调用的会话，用于在没有登录态时预览界面
func demoSession() *Session {
	s := &Session{ID: "s_demo", Title: "演示", Created: time.Now().Unix()}
	s.Msgs = []Msg{
		{Role: "user", Content: "帮我看下这个目录里都有啥，然后告诉我还缺什么"},
		{Role: "assistant", Content: "我先看一眼目录结构。", ToolCalls: []ToolCall{
			{ID: "c1", Type: "function", Function: struct {
				Name      string `json:"name"`
				Arguments string `json:"arguments"`
			}{Name: "list_dir", Arguments: `{"path":"."}`}},
		}},
		{Role: "tool", ToolCallID: "c1", Name: "list_dir", Content: "cmd/\ndocs/\ninternal/\ngo.mod\ngo.sum\nmain.go\nREADME.md"},
		{Role: "assistant", Content: "目录挺干净的，`cmd/` `internal/` 分层明确。**还缺两样**：\n\n1. `Makefile`：现在只能手动敲 `go build`\n2. `LICENSE`：README 里写了 MIT，但文件不在\n\n要我补上吗？"},
	}
	return s
}

// demoAgent 模拟一次完整的工具调用流程，仅用于界面预览
func (a *App) demoAgent(prompt string) {
	defer func() {
		a.mu.Lock()
		a.busy = false
		a.status = "就绪"
		a.mu.Unlock()
		a.dirty = true
	}()

	a.mu.Lock()
	a.busy = true
	a.status = "正在思考…"
	a.stream = ""
	a.mu.Unlock()
	a.dirty = true

	time.Sleep(300 * time.Millisecond)
	for _, ch := range strings.Split("好，我先看看这个目录下的文件。", "") {
		a.mu.Lock()
		a.stream += ch
		a.mu.Unlock()
		a.dirty = true
		time.Sleep(18 * time.Millisecond)
	}

	call := ToolCall{ID: "d1", Type: "function"}
	call.Function.Name = "list_dir"
	call.Function.Arguments = `{"path":"."}`
	a.mu.Lock()
	a.sess.Msgs = append(a.sess.Msgs, Msg{Role: "assistant", Content: "好，我先看看这个目录下的文件。", ToolCalls: []ToolCall{call}})
	a.stream = ""
	a.reason = ""
	a.status = "执行 list_dir"
	a.mu.Unlock()
	a.dirty = true

	time.Sleep(500 * time.Millisecond)
	a.mu.Lock()
	a.sess.Msgs = append(a.sess.Msgs, Msg{Role: "tool", ToolCallID: "d1", Name: "list_dir",
		Content: "assets/\ncmd/\ndocs/\ninternal/\ngo.mod\ngo.sum\nmain.go\nREADME.md\nLICENSE.txt"})
	a.status = "正在思考…"
	a.mu.Unlock()
	a.dirty = true

	time.Sleep(400 * time.Millisecond)
	final := "目录结构是这样的：`cmd/` 放入口、`internal/` 放实现、`assets/` 是静态资源。\n\n" +
		"**两点观察：**\n" +
		"1. 已经有 `LICENSE.txt` 了，但 README 里没提到，容易让人以为没授权\n" +
		"2. 缺 `Makefile`，现在只能手敲 `go build`\n\n" +
		"```\n" +
		"build:\n\tgo build -o bin/yaonet .\n" +
		"```\n\n要我把这个 Makefile 写进去吗？"
	for _, ch := range strings.Split(final, "") {
		a.mu.Lock()
		a.stream += ch
		a.mu.Unlock()
		a.dirty = true
		time.Sleep(10 * time.Millisecond)
	}
	a.mu.Lock()
	last := a.stream
	a.stream = ""
	a.sess.Msgs = append(a.sess.Msgs, Msg{Role: "assistant", Content: last})
	a.mu.Unlock()
	a.dirty = true
}
