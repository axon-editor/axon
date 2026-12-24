// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package agentcli

import (
	"fmt"
	"os"
	"runtime/debug"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/start"
	"github.com/GordenArcher/axon-core/internal/agentcli/workspacepath"
	store "github.com/GordenArcher/axon-core/internal/sessions"
	"github.com/google/uuid"
)

// Run is the command router for the shipped `axon` binary. The product
// experience is the full-screen TUI: a bare invocation starts it in the current
// directory, and a path starts it in that project. `gui` is the explicit handoff
// back to the desktop editor.
func Run(args []string) int {
	if len(args) == 0 {
		return runTUI("", false, "")
	}

	switch args[0] {
	case "help", "--help", "-h":
		printHelp()
		return 0
	case "version", "--version", "-v":
		printVersion()
		return 0
	case "gui":
		return runGUI(args[1:])
	case "resume":
		return runResume(args[1:])
	default:
		if strings.HasPrefix(args[0], "-") {
			fmt.Fprintln(os.Stderr, "Unknown option:", args[0])
			printHelp()
			return 1
		}
		return runTUI(args[0], false, "")
	}
}

// runResume keeps the historical `axon resume /path` project picker and adds
// direct UUID resume so the farewell screen can hand the user a complete
// command that opens one exact conversation.
func runResume(args []string) int {
	if len(args) == 0 {
		return runTUI("", true, "")
	}
	target := strings.TrimSpace(args[0])
	if _, err := uuid.Parse(target); err == nil {
		workspace, ok := findSessionWorkspace(target)
		if !ok {
			fmt.Fprintln(os.Stderr, "Session not found:", target)
			return 1
		}
		return runTUI(workspace, true, target)
	}
	return runTUI(target, true, "")
}

func findSessionWorkspace(id string) (string, bool) {
	sessions, err := store.Open()
	if err != nil {
		return "", false
	}
	defer func() {
		_ = sessions.Close()
	}()
	record, err := sessions.LoadSession(id)
	if err != nil || strings.TrimSpace(record.Workspace) == "" {
		return "", false
	}
	return record.Workspace, true
}

func runTUI(path string, resume bool, resumeSessionID string) int {
	workspace, err := workspaceFor(path)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return start.Run(workspace, resume, resumeSessionID)
}

func runGUI(args []string) int {
	path := "."
	if len(args) > 0 {
		path = args[0]
	}
	if err := openInEditor(path); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}

func workspaceFor(path string) (string, error) {
	target := strings.TrimSpace(path)
	if target == "" {
		workingDirectory, err := os.Getwd()
		if err != nil {
			return "", err
		}
		target = workingDirectory
	}
	return workspacepath.NormalizeWorkspacePath(target)
}

func printVersion() {
	version := "dev"
	if info, ok := debug.ReadBuildInfo(); ok &&
		info.Main.Version != "" &&
		info.Main.Version != "(devel)" {
		version = info.Main.Version
	}
	fmt.Printf("axon %s\n", version)
}

func printHelp() {
	fmt.Println(`Axon Agent

Usage:
  axon                         start the agent TUI in the current directory
  axon /path/to/project        start the agent TUI in a project
  axon gui                     open the current directory in the Axon editor
  axon gui /path/to/project    open a project in the Axon editor
  axon resume                  resume a saved terminal conversation
  axon resume <session-id>     resume a specific conversation
  axon resume /path/to/project resume a conversation in a project
  axon help                    show this help
  axon version                 print the CLI version

Keys inside the TUI:
  Enter          send
  Shift+Enter    newline
  Esc            cancel the current response
  Ctrl+C         quit
  PgUp/PgDn      scroll the transcript`)
}
