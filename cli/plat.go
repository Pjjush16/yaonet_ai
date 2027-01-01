package main

import (
	"os"

	"golang.org/x/term"
)

func termSize() (int, int, error) {
	return term.GetSize(int(os.Stdout.Fd()))
}

func makeRaw() (func(), error) {
	fd := int(os.Stdin.Fd())
	old, err := term.MakeRaw(fd)
	if err != nil {
		return func() {}, err
	}
	enableVT()
	return func() { term.Restore(fd, old) }, nil
}
