// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package clipboard

import (
	"fmt"
	"os"

	"github.com/atotto/clipboard"
	"github.com/charmbracelet/x/ansi"
)

// writeSystem is a variable so tests can exercise fallback behavior without
// replacing the developer's real clipboard.
var writeSystem = clipboard.WriteAll

// Write copies text to the local clipboard first. Remote shells often lack a
// system clipboard helper, so OSC 52 gives the terminal a second chance to
// handle the copy instead of failing silently.
func Write(text string) error {
	if err := writeSystem(text); err == nil {
		return nil
	}
	if _, err := fmt.Fprint(os.Stdout, ansi.SetSystemClipboard(text)); err != nil {
		return err
	}
	return nil
}
