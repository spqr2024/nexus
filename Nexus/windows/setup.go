package main

import (
	"archive/zip"
	"bytes"
	_ "embed"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

//go:embed payload.zip
var payload []byte

func install() error {
	base := os.Getenv("LOCALAPPDATA")
	if !filepath.IsAbs(base) {
		return fmt.Errorf("Не найдена папка LocalAppData")
	}
	base = filepath.Join(base, "Nexus")
	if err := os.MkdirAll(base, 0700); err != nil {
		return err
	}
	tmp, err := os.MkdirTemp(base, "app-")
	if err != nil {
		return err
	}
	fmt.Println("Nexus | Распаковка приложения и Python для Windows x64…")
	z, err := zip.NewReader(bytes.NewReader(payload), int64(len(payload)))
	if err != nil {
		return err
	}
	for _, f := range z.File {
		name := filepath.FromSlash(f.Name)
		if !filepath.IsLocal(name) {
			return fmt.Errorf("Некорректное имя файла")
		}
		dst := filepath.Join(tmp, name)
		if err = os.MkdirAll(filepath.Dir(dst), 0700); err != nil {
			return err
		}
		in, e := f.Open()
		if e != nil {
			return e
		}
		out, e := os.OpenFile(dst, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if e != nil {
			return e
		}
		_, e = io.Copy(out, in)
		in.Close()
		ce := out.Close()
		if e != nil {
			return e
		}
		if ce != nil {
			return ce
		}
	}
	mode := "install"
	if len(os.Args) > 1 && os.Args[1] == "--self-test" {
		mode = "test"
	}
	cmd := exec.Command(filepath.Join(tmp, "python.exe"), filepath.Join(tmp, "desktop.py"), mode)
	cmd.Dir = tmp
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	cmd.Stdin = os.Stdin
	return cmd.Run()
}
func main() {
	syscall.NewLazyDLL("kernel32.dll").NewProc("SetConsoleOutputCP").Call(65001)
	if e := install(); e != nil {
		fmt.Println("Nexus:", e)
		if len(os.Args) == 1 {
			fmt.Println("Нажмите Enter для выхода")
			fmt.Scanln()
		}
		os.Exit(1)
	}
}
