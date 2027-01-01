package main

import (
	"fmt"
	"os"
	"strings"
	"unicode"

	qrcode "github.com/skip2/go-qrcode"
	"golang.org/x/term"
)

// ---------- 样式 ----------

const (
	cReset = "\x1b[0m"
	cDim   = "38;5;246"
	cFaint = "38;5;238"
	cText  = "38;5;253"
	cMain  = "38;5;79"
	cBlue  = "38;5;111"
	cWarn  = "38;5;215"
	cErr   = "38;5;203"
	cBold  = "1"
)

type Span struct {
	T string
	S string
}

type Line []Span

func ln(spans ...Span) Line { return Line(spans) }
func txt(s string) Span     { return Span{s, cText} }
func st(s string, style string) Span {
	return Span{s, style}
}

// ---------- 宽度 ----------

func runeWidth(r rune) int {
	if r == 0 {
		return 0
	}
	if r < 32 {
		return 0
	}
	if r < 127 {
		return 1
	}
	if unicode.Is(unicode.Mn, r) {
		return 0
	}
	switch {
	case r >= 0x1100 && r <= 0x115F,
		r >= 0x2E80 && r <= 0x303E,
		r >= 0x3041 && r <= 0x33FF,
		r >= 0x3400 && r <= 0x4DBF,
		r >= 0x4E00 && r <= 0x9FFF,
		r >= 0xA000 && r <= 0xA4CF,
		r >= 0xA960 && r <= 0xA97F,
		r >= 0xAC00 && r <= 0xD7A3,
		r >= 0xF900 && r <= 0xFAFF,
		r >= 0xFE10 && r <= 0xFE19,
		r >= 0xFE30 && r <= 0xFE6F,
		r >= 0xFF00 && r <= 0xFF60,
		r >= 0xFFE0 && r <= 0xFFE6,
		r >= 0x1F300 && r <= 0x1F64F,
		r >= 0x1F900 && r <= 0x1F9FF,
		r >= 0x20000 && r <= 0x3FFFD:
		return 2
	}
	return 1
}

func strWidth(s string) int {
	w := 0
	for _, r := range s {
		w += runeWidth(r)
	}
	return w
}

// wrapLine 按显示宽度切行，保留样式
func wrapLine(l Line, width int) []Line {
	if width < 4 {
		width = 4
	}
	var out []Line
	cur := Line{}
	cw := 0
	for _, sp := range l {
		var buf strings.Builder
		for _, r := range sp.T {
			rw := runeWidth(r)
			if cw+rw > width {
				if buf.Len() > 0 {
					cur = append(cur, Span{buf.String(), sp.S})
					buf.Reset()
				}
				out = append(out, cur)
				cur = Line{}
				cw = 0
			}
			buf.WriteRune(r)
			cw += rw
		}
		if buf.Len() > 0 {
			cur = append(cur, Span{buf.String(), sp.S})
		}
	}
	if len(cur) > 0 {
		out = append(out, cur)
	}
	if len(out) == 0 {
		out = append(out, Line{})
	}
	return out
}

func (l Line) render() string {
	var sb strings.Builder
	for _, sp := range l {
		if sp.S == "" {
			sb.WriteString(sp.T)
			continue
		}
		sb.WriteString("\x1b[" + sp.S + "m")
		sb.WriteString(sp.T)
		sb.WriteString(cReset)
	}
	return sb.String()
}

// ---------- 二维码 ----------

// termWidth 取终端列数；拿不到时按 80 兜底
func termWidth() int {
	if w, _, err := term.GetSize(int(os.Stdout.Fd())); err == nil && w > 20 {
		return w
	}
	return 80
}

// clipStr 按显示宽度截断（CJK 算两列），超出补省略号
func clipStr(s string, maxw int) string {
	if strWidth(s) <= maxw {
		return s
	}
	if maxw < 3 {
		return "…"
	}
	var b strings.Builder
	w := 0
	for _, r := range s {
		rw := runeWidth(r)
		if w+rw > maxw-1 {
			break
		}
		b.WriteRune(r)
		w += rw
	}
	b.WriteString("…")
	return b.String()
}

func showQR(url, code, host string) {
	fmt.Print("\x1b[2J\x1b[H")
	fmt.Printf("\x1b[%sm  YAONET CLI\x1b[0m  \x1b[%sm· 设备授权\x1b[0m\n\n", cBold+";"+cMain, cDim)
	fmt.Printf("  \x1b[%sm用手机扫下面的码，在打开的页面点「确认授权」\x1b[0m\n\n", cText)

	tw := termWidth()

	// 半块字符 + 前景/背景双色：不论终端是深色还是浅色主题，都是一张白底黑码
	drawQR := func(m [][]bool) {
		const fgDark = "\x1b[38;2;16;16;16m"
		const fgLite = "\x1b[38;2;255;255;255m"
		const bgDark = "\x1b[48;2;16;16;16m"
		const bgLite = "\x1b[48;2;255;255;255m"
		for y := 0; y < len(m); y += 2 {
			var sb strings.Builder
			sb.WriteString("  ")
			for x := 0; x < len(m[y]); x++ {
				top := m[y][x]
				bot := false
				if y+1 < len(m) {
					bot = m[y+1][x]
				}
				fg := fgLite
				if top {
					fg = fgDark
				}
				bg := bgLite
				if bot {
					bg = bgDark
				}
				sb.WriteString(fg + bg + "▀" + cReset)
			}
			fmt.Println(sb.String())
		}
		fmt.Println()
	}

	// 二维码的白边（quiet zone）是扫码识别的前提，不能为省宽度去掉；
	// 终端放不下时就干脆不画，只留链接和短码。
	if q, err := qrcode.New(url, qrcode.Medium); err == nil {
		q.DisableBorder = false
		if m := q.Bitmap(); len(m[0])+2 <= tw {
			drawQR(m)
		} else {
			fmt.Printf("  \x1b[%sm终端太窄（%d 列），放不下二维码——用手机打开下面的链接，或直接用短码。\x1b[0m\n\n", cWarn, tw)
		}
	}

	fmt.Printf("  \x1b[%sm扫不了的话，打开这个链接：\x1b[0m\n", cDim)
	fmt.Printf("  \x1b[%sm%s\x1b[0m\n\n", cBlue, url)
	// 沙箱/CI 主机名可能极长，按剩余列数截断，避免整行折到下一行破坏版式
	avail := tw - 2 - strWidth("设备码 "+code+" · 这台机器：") - 1
	if avail < 6 {
		avail = 6
	}
	short := clipStr(host, avail)
	fmt.Printf("  \x1b[%sm设备码 \x1b[1m%s\x1b[0m\x1b[%sm · 这台机器：%s\x1b[0m\n\n", cDim, code, cDim, short)
	fmt.Printf("  \x1b[%sm等待授权", cWarn)
}

// ---------- 屏幕 ----------

type Screen struct {
	w, h int
}

func newScreen() *Screen {
	s := &Screen{w: 80, h: 24}
	s.resize()
	return s
}

func (s *Screen) resize() {
	w, h, err := termSize()
	if err == nil && w > 0 && h > 0 {
		s.w, s.h = w, h
	}
}

var out *os.File = os.Stdout

func enterAlt() {
	fmt.Print("\x1b[?1049h\x1b[?25l\x1b[2J")
}

func exitAlt() {
	fmt.Print("\x1b[?25h\x1b[?1049l")
}

// draw 把若干行画到屏幕，顶部对齐
func draw(s *Screen, lines []Line, top int) {
	var sb strings.Builder
	sb.WriteString("\x1b[H")
	width := s.w - 1 // 留一列，避免自动换行把屏幕顶掉
	total := s.h - 1 // 最后一列不占，减少滚屏风险
	for i := 0; i < total; i++ {
		sb.WriteString("\x1b[K")
		idx := top + i
		if idx >= 0 && idx < len(lines) {
			sb.WriteString(padTo(lines[idx], width))
		}
		sb.WriteString("\r\n")
	}
	sb.WriteString("\x1b[K")
	if idx := top + total; idx >= 0 && idx < len(lines) {
		sb.WriteString(padTo(lines[idx], width))
	}
	out.WriteString(sb.String())
}

func padTo(l Line, w int) string {
	r := l.render()
	pad := w - strWidth(plain(l))
	if pad > 0 {
		r += strings.Repeat(" ", pad)
	}
	return r
}

func plain(l Line) string {
	var sb strings.Builder
	for _, sp := range l {
		sb.WriteString(sp.T)
	}
	return sb.String()
}
