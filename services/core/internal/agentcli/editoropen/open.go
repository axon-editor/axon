// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

// Package editoropen launches the desktop editor from the CLI. Keeping the
// platform-specific handoff here lets `axon gui` and the agent's open_pdf tool
// share one implementation instead of each maintaining its own launch paths.
package editoropen

import (
	"fmt"
	"os/exec"
	"path/filepath"
	"runtime"
)

// OpenFolder launches Axon with targetPath as the workspace folder.
func OpenFolder(targetPath string) error {
	absolutePath, err := filepath.Abs(targetPath)
	if err != nil {
		return err
	}
	return launch(absolutePath, false)
}

// OpenFile launches Axon with targetPath opened as a tab inside its parent
// workspace. On macOS Launch Services delivers the path through open-file, so
// the app can distinguish a file from a folder while keeping the same command.
func OpenFile(targetPath string) error {
	absolutePath, err := filepath.Abs(targetPath)
	if err != nil {
		return err
	}
	return launch(absolutePath, true)
}

func launch(absolutePath string, isFile bool) error {
	switch runtime.GOOS {
	case "darwin":
		return exec.Command("open", "-a", "Axon", absolutePath).Run()
	case "linux":
		if isFile {
			return exec.Command(
				"axon-editor",
				"--axon-open-folder",
				filepath.Dir(absolutePath),
				"--axon-open-file",
				absolutePath,
			).Start()
		}
		return exec.Command("axon-editor", "--axon-open-folder", absolutePath).Start()
	case "windows":
		if isFile {
			return exec.Command(
				"cmd",
				"/c",
				"start",
				"",
				"Axon",
				"--axon-open-folder",
				filepath.Dir(absolutePath),
				"--axon-open-file",
				absolutePath,
			).Run()
		}
		return exec.Command(
			"cmd",
			"/c",
			"start",
			"",
			"Axon",
			"--axon-open-folder",
			absolutePath,
		).Run()
	default:
		return fmt.Errorf("unsupported platform: %s", runtime.GOOS)
	}
}
