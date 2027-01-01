package main

import (
	"bytes"
	"context"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"time"
)

type ToolDef struct {
	Type     string `json:"type"`
	Function struct {
		Name        string         `json:"name"`
		Description string         `json:"description"`
		Parameters  map[string]any `json:"parameters"`
	} `json:"function"`
}

func mkTool(name, desc string, props map[string]any, required []string) ToolDef {
	t := ToolDef{Type: "function"}
	t.Function.Name = name
	t.Function.Description = desc
	t.Function.Parameters = map[string]any{
		"type":       "object",
		"properties": props,
		"required":   required,
	}
	return t
}

func strProp(desc string) map[string]any {
	return map[string]any{"type": "string", "description": desc}
}

func numProp(desc string) map[string]any {
	return map[string]any{"type": "integer", "description": desc}
}

var toolDefs = []ToolDef{
	mkTool("read_file", "读取一个文本文件的内容。大文件请用 offset/limit 分页。", map[string]any{
		"path":   strProp("文件路径，绝对路径或相对当前工作目录"),
		"offset": numProp("从第几行开始（1 起），默认 1"),
		"limit":  numProp("最多读多少行，默认 400"),
	}, []string{"path"}),
	mkTool("write_file", "写入（覆盖）一个文件，目录不存在会自动创建。", map[string]any{
		"path":    strProp("文件路径"),
		"content": strProp("完整文件内容"),
	}, []string{"path", "content"}),
	mkTool("edit_file", "把文件里的一段原文替换成新内容。原文必须唯一匹配，否则失败。", map[string]any{
		"path":       strProp("文件路径"),
		"old_string": strProp("要被替换的原文，必须与文件内容逐字符一致"),
		"new_string": strProp("替换成的新内容，留空表示删除"),
	}, []string{"path", "old_string", "new_string"}),
	mkTool("list_dir", "列出一个目录下的文件和子目录。", map[string]any{
		"path": strProp("目录路径，默认当前目录"),
	}, nil),
	mkTool("glob", "按通配符查找文件，支持 ** 递归匹配。", map[string]any{
		"pattern": strProp("通配符，例如 **/*.go 或 src/**/test_*.py"),
	}, []string{"pattern"}),
	mkTool("grep", "在文件里按正则搜索内容，返回 文件:行号: 内容。", map[string]any{
		"pattern": strProp("正则表达式"),
		"path":    strProp("搜索根目录，默认当前目录"),
		"include": strProp("只搜索匹配这个通配符的文件，例如 *.go"),
	}, []string{"pattern"}),
	mkTool("run_shell", "在本机执行一条 shell 命令（Windows 用 cmd，其他用 sh），返回标准输出与错误。", map[string]any{
		"command": strProp("要执行的命令"),
		"cwd":     strProp("工作目录，默认项目根目录"),
	}, []string{"command"}),
}

// ---------- 权限分级 ----------

const (
	permStrict = 0 // 什么都问
	permDanger = 1 // 危险才问
	permYolo   = 2 // 什么都不问
)

var permNames = []string{"严格", "危险才问", "全放行"}

var safeShellPrefix = []string{
	"ls", "dir", "cat", "type", "head", "tail", "wc", "pwd", "echo", "which", "where",
	"git status", "git diff", "git log", "git branch", "git show",
	"go build", "go vet", "go test", "go version", "node -v", "npm -v",
	"python --version", "pip list", "uname", "whoami", "date", "findstr", "grep",
}

var dangerHints = []string{
	"rm ", "rmdir", "del ", "erase", "rd ", "format", "mkfs", "dd ", "shutdown", "reboot",
	"sudo", "chmod", "chown", "git push", "git reset --hard", "git clean",
	"curl ", "wget ", "ssh ", "scp ", "nc ", "> /dev", ":(){", "taskkill", "reg add",
	"npm publish", "docker rm", "kubectl delete", "truncate",
}

func isSafeShell(cmd string) bool {
	c := strings.TrimSpace(strings.ToLower(cmd))
	if c == "" {
		return false
	}
	if strings.ContainsAny(c, "|&;`$><") {
		return false // 管道/重定向/替换一律不算只读
	}
	for _, p := range safeShellPrefix {
		if c == p || strings.HasPrefix(c, p+" ") ||
			(strings.HasPrefix(p, "git ") && strings.HasPrefix(c, p)) ||
			(strings.HasPrefix(p, "go ") && strings.HasPrefix(c, p)) {
			return true
		}
	}
	return false
}

func isDangerous(cmd string) bool {
	c := strings.ToLower(cmd)
	for _, d := range dangerHints {
		if strings.Contains(c, d) {
			return true
		}
	}
	return false
}

// needAsk 返回是否需要在执行前向用户确认
func needAsk(level int, tool string, args map[string]any) bool {
	switch level {
	case permYolo:
		return false
	case permStrict:
		return true
	}
	// danger：只读工具自动放行，写入与执行要问
	switch tool {
	case "read_file", "list_dir", "glob", "grep":
		return false
	case "run_shell":
		cmd, _ := args["command"].(string)
		if isSafeShell(cmd) {
			return false
		}
		return true
	}
	return true
}

// ---------- 执行 ----------

type ToolResult struct {
	OK     bool
	Output string
}

func resolvePath(p string) string {
	if strings.HasPrefix(p, "~/") || p == "~" {
		home, _ := os.UserHomeDir()
		if p == "~" {
			return home
		}
		return filepath.Join(home, p[2:])
	}
	abs, err := filepath.Abs(p)
	if err != nil {
		return p
	}
	return abs
}

func trunc(s string, maxLines, maxBytes int) string {
	if len(s) > maxBytes {
		s = s[:maxBytes] + "\n…（输出过长已截断）"
	}
	lines := strings.Split(s, "\n")
	if len(lines) > maxLines {
		s = strings.Join(lines[:maxLines], "\n") + fmt.Sprintf("\n…（还有 %d 行未显示）", len(lines)-maxLines)
	}
	return s
}

func runTool(name string, args map[string]any, root string) ToolResult {
	getStr := func(k string) string {
		v, _ := args[k].(string)
		return v
	}
	getInt := func(k string, def int) int {
		switch v := args[k].(type) {
		case float64:
			if v > 0 {
				return int(v)
			}
		case int:
			if v > 0 {
				return v
			}
		}
		return def
	}
	base := root
	if cwd := getStr("cwd"); cwd != "" && name == "run_shell" {
		base = resolvePath(cwd)
	}

	switch name {
	case "read_file":
		p := resolvePath(getStr("path"))
		b, err := os.ReadFile(p)
		if err != nil {
			return ToolResult{false, err.Error()}
		}
		lines := strings.Split(string(b), "\n")
		off := getInt("offset", 1) - 1
		if off < 0 || off >= len(lines) {
			off = 0
		}
		lim := getInt("limit", 400)
		end := off + lim
		if end > len(lines) {
			end = len(lines)
		}
		var sb strings.Builder
		for i := off; i < end; i++ {
			sb.WriteString(fmt.Sprintf("%d\t%s\n", i+1, lines[i]))
		}
		out := sb.String()
		if end < len(lines) {
			out += fmt.Sprintf("…（共 %d 行，已显示 %d-%d）", len(lines), off+1, end)
		}
		return ToolResult{true, trunc(out, 500, 64<<10)}

	case "write_file":
		p := resolvePath(getStr("path"))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			return ToolResult{false, err.Error()}
		}
		content := getStr("content")
		if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
			return ToolResult{false, err.Error()}
		}
		return ToolResult{true, fmt.Sprintf("已写入 %s（%d 字节）", p, len(content))}

	case "edit_file":
		p := resolvePath(getStr("path"))
		b, err := os.ReadFile(p)
		if err != nil {
			return ToolResult{false, err.Error()}
		}
		src := string(b)
		oldS := getStr("old_string")
		newS := getStr("new_string")
		if oldS == "" {
			return ToolResult{false, "old_string 不能为空"}
		}
		n := strings.Count(src, oldS)
		if n == 0 {
			return ToolResult{false, "文件里找不到这段原文，请先用 read_file 看清内容"}
		}
		if n > 1 {
			return ToolResult{false, fmt.Sprintf("这段原文出现了 %d 次，不唯一；请多带几行上下文", n)}
		}
		out := strings.Replace(src, oldS, newS, 1)
		if err := os.WriteFile(p, []byte(out), 0o644); err != nil {
			return ToolResult{false, err.Error()}
		}
		return ToolResult{true, fmt.Sprintf("已修改 %s", p)}

	case "list_dir":
		d := getStr("path")
		if d == "" {
			d = base
		}
		p := resolvePath(d)
		ents, err := os.ReadDir(p)
		if err != nil {
			return ToolResult{false, err.Error()}
		}
		var sb strings.Builder
		var dirs, files []string
		for _, e := range ents {
			if e.IsDir() {
				dirs = append(dirs, e.Name()+"/")
			} else {
				info, _ := e.Info()
				sz := int64(0)
				if info != nil {
					sz = info.Size()
				}
				files = append(files, fmt.Sprintf("%s (%s)", e.Name(), humanSize(sz)))
			}
		}
		sort.Strings(dirs)
		sort.Strings(files)
		for _, d := range dirs {
			sb.WriteString(d + "\n")
		}
		for _, f := range files {
			sb.WriteString(f + "\n")
		}
		if sb.Len() == 0 {
			return ToolResult{true, "（空目录）"}
		}
		return ToolResult{true, trunc(sb.String(), 300, 32<<10)}

	case "glob":
		pat := getStr("pattern")
		if pat == "" {
			return ToolResult{false, "pattern 不能为空"}
		}
		hits := globMatch(base, pat)
		if len(hits) == 0 {
			return ToolResult{true, "（没有匹配的文件）"}
		}
		return ToolResult{true, trunc(strings.Join(hits, "\n"), 300, 32<<10)}

	case "grep":
		rx, err := regexp.Compile(getStr("pattern"))
		if err != nil {
			return ToolResult{false, "正则有误：" + err.Error()}
		}
		rootDir := getStr("path")
		if rootDir == "" {
			rootDir = base
		}
		inc := getStr("include")
		var sb strings.Builder
		count := 0
		filepath.WalkDir(resolvePath(rootDir), func(p string, d fs.DirEntry, err error) error {
			if err != nil || count >= 200 {
				return nil
			}
			name := d.Name()
			if d.IsDir() {
				if name == ".git" || name == "node_modules" || name == "dist" || name == "build" || name == ".next" {
					return filepath.SkipDir
				}
				return nil
			}
			if inc != "" {
				if ok, _ := path.Match(inc, name); !ok {
					return nil
				}
			}
			info, e2 := d.Info()
			if e2 != nil || info.Size() > 2<<20 {
				return nil
			}
			b, e3 := os.ReadFile(p)
			if e3 != nil || bytes.IndexByte(b, 0) >= 0 {
				return nil
			}
			rel, _ := filepath.Rel(resolvePath(rootDir), p)
			for i, line := range strings.Split(string(b), "\n") {
				if count >= 200 {
					break
				}
				if rx.MatchString(line) {
					if len(line) > 300 {
						line = line[:300] + "…"
					}
					sb.WriteString(fmt.Sprintf("%s:%d: %s\n", filepath.ToSlash(rel), i+1, strings.TrimSpace(line)))
					count++
				}
			}
			return nil
		})
		if sb.Len() == 0 {
			return ToolResult{true, "（没有匹配内容）"}
		}
		return ToolResult{true, trunc(sb.String(), 300, 32<<10)}

	case "run_shell":
		cmdStr := getStr("command")
		if strings.TrimSpace(cmdStr) == "" {
			return ToolResult{false, "command 不能为空"}
		}
		ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
		defer cancel()
		var cmd *exec.Cmd
		if runtime.GOOS == "windows" {
			cmd = exec.CommandContext(ctx, "cmd", "/c", cmdStr)
		} else {
			cmd = exec.CommandContext(ctx, "sh", "-c", cmdStr)
		}
		cmd.Dir = base
		var out bytes.Buffer
		cmd.Stdout = &out
		cmd.Stderr = &out
		err := cmd.Run()
		s := out.String()
		if ctx.Err() == context.DeadlineExceeded {
			return ToolResult{false, trunc(s, 200, 24<<10) + "\n（命令超时 120 秒被终止）"}
		}
		if err != nil {
			if s == "" {
				s = err.Error()
			}
			return ToolResult{false, trunc(s, 200, 24<<10)}
		}
		if strings.TrimSpace(s) == "" {
			s = "（命令成功，没有输出）"
		}
		return ToolResult{true, trunc(s, 200, 24<<10)}
	}
	return ToolResult{false, "未知工具：" + name}
}

func humanSize(n int64) string {
	switch {
	case n >= 1<<20:
		return fmt.Sprintf("%.1fMB", float64(n)/(1<<20))
	case n >= 1<<10:
		return fmt.Sprintf("%.1fKB", float64(n)/(1<<10))
	}
	return fmt.Sprintf("%dB", n)
}

// globMatch 支持 ** 的相对通配
func globMatch(root, pattern string) []string {
	pat := filepath.ToSlash(pattern)
	var hits []string
	filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		name := d.Name()
		if d.IsDir() {
			if name == ".git" || name == "node_modules" || name == "dist" || name == "build" || name == ".next" || name == "vendor" {
				return filepath.SkipDir
			}
			return nil
		}
		rel, e := filepath.Rel(root, p)
		if e != nil {
			return nil
		}
		rel = filepath.ToSlash(rel)
		if matchGlob(pat, rel) {
			hits = append(hits, rel)
			if len(hits) >= 300 {
				return filepath.SkipAll
			}
		}
		return nil
	})
	sort.Strings(hits)
	return hits
}

func matchGlob(pat, name string) bool {
	if !strings.Contains(pat, "**") {
		ok, _ := path.Match(pat, name)
		return ok
	}
	// 把 ** 展开成正则
	var sb strings.Builder
	sb.WriteString("^")
	for i := 0; i < len(pat); i++ {
		c := pat[i]
		if c == '*' && i+1 < len(pat) && pat[i+1] == '*' {
			sb.WriteString(".*")
			i++
			if i+1 < len(pat) && pat[i+1] == '/' {
				i++
				sb.WriteString("/?")
			}
			continue
		}
		switch c {
		case '*':
			sb.WriteString("[^/]*")
		case '?':
			sb.WriteString("[^/]")
		case '.', '+', '(', ')', '|', '^', '$', '{', '}', '[', ']', '\\':
			sb.WriteString("\\" + string(c))
		default:
			sb.WriteByte(c)
		}
	}
	sb.WriteString("$")
	rx, err := regexp.Compile(sb.String())
	if err != nil {
		return false
	}
	return rx.MatchString(name)
}
