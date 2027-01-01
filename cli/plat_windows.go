//go:build windows

package main

import (
	"syscall"
	"unsafe"
)

var (
	kernel32           = syscall.NewLazyDLL("kernel32.dll")
	procGetConsoleMode = kernel32.NewProc("GetConsoleMode")
	procSetConsoleMode = kernel32.NewProc("SetConsoleMode")
)

// enableVT 打开 Windows 控制台的 ANSI 转义支持
func enableVT() {
	for _, h := range []int{-11, -12} { // STD_OUTPUT_HANDLE, STD_ERROR_HANDLE
		handle := syscall.Handle(h)
		if h == -11 {
			handle = syscall.Stdout
		} else {
			handle = syscall.Stderr
		}
		var mode uint32
		r, _, _ := procGetConsoleMode.Call(uintptr(handle), uintptr(unsafe.Pointer(&mode)))
		if r == 0 {
			continue
		}
		const enableVirtualTerminalProcessing = 0x0004
		procSetConsoleMode.Call(uintptr(handle), uintptr(mode|enableVirtualTerminalProcessing))
	}
}
