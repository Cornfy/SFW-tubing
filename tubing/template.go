// Built from the pinned core module so the desktop and Android parsers match.
package main

import (
	"fmt"
	"io"
	"os"

	"github.com/sagernet/sing-box/experimental/libbox/subtool"
)

func main() {
	const limit = 16 << 20
	source, err := io.ReadAll(io.LimitReader(os.Stdin, limit+1))
	if err != nil || len(source) > limit {
		fmt.Fprintln(os.Stderr, "Unable to read template (16 MiB limit)")
		os.Exit(1)
	}
	config, err := subtool.ProcessTemplateString(string(source))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	if _, err = os.Stdout.WriteString(config); err != nil {
		os.Exit(1)
	}
}
