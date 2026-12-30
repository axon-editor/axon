// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package brand

import (
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"
)

const (
	artWidth    = 36
	topLines    = 3
	compactMark = "AXON"
	tagline     = "Terminal agent for your workspace"
)

var artwork = []string{
	"  █████╗ ██╗  ██╗ ██████╗ ███╗   ██╗",
	" ██╔══██╗╚██╗██╔╝██╔═══██╗████╗  ██║",
	" ███████║ ╚███╔╝ ██║   ██║██╔██╗ ██║",
	" ██╔══██║ ██╔██╗ ██║   ██║██║╚██╗██║",
	" ██║  ██║██╔╝ ██╗╚██████╔╝██║ ╚████║",
	" ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝",
}

var (
	cyanStyle = lipgloss.NewStyle().
			Foreground(lipgloss.Color(theme.HexCyan)).
			Bold(true)
	tealStyle = lipgloss.NewStyle().
			Foreground(lipgloss.Color(theme.HexTeal)).
			Bold(true)
)

// Render centers the AXON wordmark in an empty transcript viewport. The top
// lines stay cyan and fade into teal so the empty screen carries the Axon
// palette without competing with the composer.
func Render(width, height int) string {
	return RenderAnchored(width, height, height)
}

// RenderWordmark renders the unboxed AXON wordmark centered for a persistent
// terminal farewell after the alternate screen closes.
func RenderWordmark(width int) string {
	return strings.Join(wordmarkLines(width), "\n")
}

func wordmarkLines(width int) []string {
	if width < artWidth {
		return []string{centerLine(cyanStyle.Render(compactMark), width)}
	}
	leftPad := strings.Repeat(" ", max(0, (width-artWidth)/2))
	lines := make([]string, 0, len(artwork))
	for index, line := range artwork {
		style := cyanStyle
		if index >= topLines {
			style = tealStyle
		}
		lines = append(lines, leftPad+style.Render(line))
	}
	return lines
}

func heroLines(width int) []string {
	lines := wordmarkLines(width)
	lines = append(
		lines,
		"",
		centerLine(theme.Subtle.Render(tagline), width),
	)
	return lines
}

func centerLine(line string, width int) string {
	if width <= 0 {
		return ""
	}
	// Clamping before centering keeps the empty state inside narrow terminals
	// where the artwork or tagline is wider than the viewport.
	line = ansi.Truncate(line, width, "…")
	padding := max(0, (width-lipgloss.Width(line))/2)
	return strings.Repeat(" ", padding) + line
}

// RenderAnchored centers the wordmark and tagline against a stable transcript
// height when possible. Panels open below the transcript by shrinking its
// height, so using the unshrunk height as the anchor keeps the empty state from
// jumping every time a slash menu or report appears.
func RenderAnchored(width, height, anchorHeight int) string {
	if height <= 0 {
		return ""
	}
	lines := heroLines(width)

	if height <= len(lines) {
		return strings.Join(lines[:max(1, height)], "\n")
	}
	if anchorHeight < len(lines) {
		anchorHeight = height
	}
	topPad := (anchorHeight - len(lines)) / 2
	if topPad+len(lines) > height {
		topPad = (height - len(lines)) / 2
	}
	bottomPad := height - topPad - len(lines)
	rows := make([]string, 0, height)
	for range topPad {
		rows = append(rows, "")
	}
	rows = append(rows, lines...)
	for range bottomPad {
		rows = append(rows, "")
	}
	return strings.Join(rows, "\n")
}
