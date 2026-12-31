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
	hintSeparator     = " · "
)

// HitAction is one clickable span inside the approval card. Row and X are
// relative to the rendered View so the app can translate them to screen cells.
type HitAction struct {
	Kind  string
	Row   int
	X     int
	Width int
}

type approvalHint struct {
	kind  string
	label string
}

func (a Approval) hintActions() []approvalHint {
	actions := []approvalHint{{kind: "allow", label: "enter/y allow once"}}
	if a.AllowSession {
		actions = append(actions, approvalHint{
			kind:  "session",
			label: "a allow for this session",
		})
	}
	return append(actions, approvalHint{kind: "deny", label: "n/esc deny"})
}

func (a Approval) detailLines(height int) []string {
	details := strings.Split(surface.Sanitize(a.Details), "\n")
	availableDetails := height - approvalFixedRows
	if availableDetails >= len(details) {
		return details
	}
	if availableDetails <= 0 {
		return nil
	}
	return append(details[:availableDetails-1], ellipsis)
}

func (a Approval) rawLines(height int) []string {
	lines := []string{
		theme.Header.Render("Approval required"),
		"",
		theme.ToolName.Render(sanitizeInline(a.ToolName)) + "  " +
			theme.ToolMeta.Render(sanitizeInline(a.Summary)),
		"",
	}
	for _, line := range a.detailLines(height) {
		lines = append(lines, theme.ToolResult.Render(line))
	}
	lines = append(lines, "")
	lines = append(lines, theme.ToolMeta.Render(a.Hints()))
	return lines
}

func (a Approval) View(width, height int) string {
	width = max(1, width)
	height = max(1, height)
	rows := surface.BlockAccent(
		a.rawLines(height),
		width,
		theme.ToolSurface(),
		theme.ToolAccent(),
	)
	if len(rows) > height {
		rows = rows[:height]
	}
	return strings.Join(rows, "\n")
}

// HitActions reports the clickable allow/session/deny spans on the hint row.
// Hidden hint rows on a very short terminal produce no targets.
func (a Approval) HitActions(height int) []HitAction {
	height = max(1, height)
	hintRow := len(a.rawLines(height))
	if hintRow >= height {
		return nil
	}
	actions := make([]HitAction, 0, 3)
	offset := 0
	for _, hint := range a.hintActions() {
		actions = append(actions, HitAction{
			Kind:  hint.kind,
			Row:   hintRow,
			X:     surface.PaddingX + offset,
			Width: len(hint.label),
		})
		offset += len(hint.label) + len(hintSeparator)
	}
	return actions
}

// Hints is exported so the app can keep its bottom shortcut row in sync with
// the active approval keys instead of showing composer actions.
func (a Approval) Hints() string {
	actions := a.hintActions()
	labels := make([]string, 0, len(actions))
	for _, action := range actions {
		labels = append(labels, action.label)
	}
	return strings.Join(labels, hintSeparator)
}

func sanitizeInline(value string) string {
	return strings.TrimSpace(strings.ReplaceAll(surface.Sanitize(value), "\n", " "))
}
