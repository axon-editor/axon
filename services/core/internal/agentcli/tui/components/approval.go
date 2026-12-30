// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package components

import (
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript/surface"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
)

// Approval is the modal shown when a mutating tool needs a decision. It owns
// presentation only; the app sends the actual decision back to the agent.
type Approval struct {
	ToolName     string
	Summary      string
	Details      string
	AllowSession bool
}

const (
	// approvalFixedRows covers the header, command line, hint row, and the
	// card padding so detail truncation keeps the controls visible.
	approvalFixedRows = 8
	ellipsis          = "…"
)

func (a Approval) View(width, height int) string {
	width = max(1, width)
	height = max(1, height)

	details := strings.Split(surface.Sanitize(a.Details), "\n")
	availableDetails := height - approvalFixedRows
	if availableDetails < len(details) {
		if availableDetails <= 0 {
			details = nil
		} else {
			details = append(details[:availableDetails-1], ellipsis)
		}
	}

	lines := []string{
		theme.Header.Render("Approval required"),
		"",
		theme.ToolName.Render(sanitizeInline(a.ToolName)) + "  " +
			theme.ToolMeta.Render(sanitizeInline(a.Summary)),
		"",
	}
	for _, line := range details {
		lines = append(lines, theme.ToolResult.Render(line))
	}

	lines = append(lines, "")
	lines = append(lines, theme.ToolMeta.Render(a.Hints()))

	rows := surface.BlockAccent(lines, width, theme.ToolSurface, theme.ToolAccent)
	if len(rows) > height {
		rows = rows[:height]
	}
	return strings.Join(rows, "\n")
}

// Hints is exported so the app can keep its bottom shortcut row in sync with
// the active approval keys instead of showing composer actions.
func (a Approval) Hints() string {
	hints := "enter/y allow once · n/esc deny"
	if a.AllowSession {
		hints = "enter/y allow once · a allow for this session · n/esc deny"
	}
	return hints
}

func sanitizeInline(value string) string {
	return strings.TrimSpace(strings.ReplaceAll(surface.Sanitize(value), "\n", " "))
}
