// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package usage

import (
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/charmbracelet/lipgloss"
)

const (
	PanelHeight            = 12
	panelBodyLines         = 7
	panelHorizontalPadding = 2
	emptyPanelBodyLines    = 1
)

// CloseRow returns the panel-local row holding the esc close hint so the app
// can make that control clickable without guessing the panel layout.
func CloseRow(value *client.UsageInfo) int {
	bodyRows := panelBodyLines
	if value == nil {
		bodyRows = emptyPanelBodyLines
	}
	return 3 + bodyRows
}

// Panel renders the /usage readout as a borderless ash panel above the
// composer. Matching the slash menu keeps the empty transcript wordmark in
// place instead of turning the report into a conversation message. Empty
// reports collapse to one body row so they do not paint a blank slab over the
// transcript, while populated reports keep the fixed height used for layout.
func Panel(value *client.UsageInfo, width int) string {
	width = max(1, width)
	innerWidth := max(1, width-panelHorizontalPadding*2)
	blank := theme.PanelSurface.Render(strings.Repeat(" ", width))

	body := make([]string, 0, panelBodyLines)
	bodyRows := panelBodyLines
	if value == nil {
		body = append(body, emptyUsageReport)
		bodyRows = emptyPanelBodyLines
	} else {
		for _, line := range strings.Split(Report(value), "\n") {
			body = append(body, strings.TrimPrefix(line, "- "))
		}
	}

	rows := make([]string, 0, PanelHeight)
	rows = append(rows, blank, blank)
	rows = append(rows, panelLine(theme.PanelTitle.Render("Usage"), len("Usage"), width))
	for index := 0; index < bodyRows; index++ {
		line := ""
		if index < len(body) {
			line = body[index]
		}
		rows = append(rows, panelTextLine(line, innerWidth, width))
	}

	hint := "esc close"
	rows = append(rows, panelLine(theme.PanelHint.Render(hint), len(hint), width))
	rows = append(rows, blank)
	return strings.Join(rows, "\n")
}

func panelTextLine(value string, innerWidth, width int) string {
	padded := padRight(truncate(value, innerWidth), innerWidth)
	gutter := strings.Repeat(" ", panelHorizontalPadding)
	return theme.PanelSurface.Render(gutter) +
		theme.PanelText.Render(padded) +
		theme.PanelSurface.Render(gutter)
}

func panelLine(content string, contentWidth, width int) string {
	gutter := strings.Repeat(" ", panelHorizontalPadding)
	fill := max(0, width-panelHorizontalPadding*2-contentWidth)
	return theme.PanelSurface.Render(gutter) +
		content +
		theme.PanelSurface.Render(strings.Repeat(" ", fill)+gutter)
}

func padRight(value string, width int) string {
	return value + strings.Repeat(" ", max(0, width-lipgloss.Width(value)))
}

func truncate(value string, width int) string {
	if width <= 0 {
		return ""
	}
	runes := []rune(value)
	if len(runes) <= width {
		return value
	}
	if width == 1 {
		return "…"
	}
	return string(runes[:width-1]) + "…"
}
