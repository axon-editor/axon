// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package slash

import (
	"fmt"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/charmbracelet/lipgloss"
)

const (
	menuMinWidth = 20
	// ANSI cells have no alpha channel, so approximate a 20% black overlay with
	// an ash-gray surface that stays subtle against a dark terminal.
	menuTextColor           = "#f1f3f5"
	menuMutedColor          = "#a8b0b8"
	menuCommandColor        = "#7dd3fc"
	menuSelectedSurface     = "#3f4348"
	menuSelectedTextColor   = "#ffffff"
	menuSelectedAccentColor = "#67e8f9"
	menuHorizontalPadding   = 2
)

var (
	menuSurface  = theme.PanelSurface.Foreground(lipgloss.Color(menuTextColor))
	menuTitle    = menuSurface.Bold(true)
	menuCommand  = menuSurface.Bold(true).Foreground(lipgloss.Color(menuCommandColor))
	menuHint     = menuSurface.Foreground(lipgloss.Color(menuMutedColor))
	menuSelected = lipgloss.NewStyle().
			Background(lipgloss.Color(menuSelectedSurface)).
			Foreground(lipgloss.Color(menuSelectedTextColor)).
			Bold(true)
	menuAccent = lipgloss.NewStyle().
			Background(lipgloss.Color(menuSelectedSurface)).
			Foreground(lipgloss.Color(menuSelectedAccentColor)).
			Bold(true)
)

// View renders a full-width borderless command list on an ash surface. Top and
// bottom padding plus horizontal gutters keep the list readable, and the
// window follows the selected command so moving through more than six
// commands never leaves the highlight off-screen.
func (m Menu) View(width int) string {
	width = max(menuMinWidth, width)
	innerWidth := max(1, width-menuHorizontalPadding*2)

	visible := m.Len()
	if visible > maxVisibleCommands {
		visible = maxVisibleCommands
	}
	start := 0
	if visible > 0 && m.selected >= visible {
		start = m.selected - visible + 1
	}

	rows := make([]string, 0, visible+4)
	blank := menuSurface.Render(strings.Repeat(" ", width))
	rows = append(rows, blank)

	headerText := "Commands"
	header := menuTitle.Render(headerText)
	if m.Len() > 0 {
		count := fmt.Sprintf(" %d/%d", m.selected+1, m.Len())
		header += menuHint.Render(count)
		headerText += count
	}
	rows = append(rows, padSurface(header, lipgloss.Width(headerText), width))

	nameWidth := 0
	for index := start; index < start+visible && index < m.Len(); index++ {
		nameWidth = max(nameWidth, lipgloss.Width("/"+m.commands[index].Name))
	}
	if visible == 0 {
		message := truncate("No matching commands", innerWidth)
		rows = append(rows, padSurface(menuHint.Render(message), lipgloss.Width(message), width))
	}
	for index := start; index < start+visible && index < m.Len(); index++ {
		rows = append(rows, m.renderRow(m.commands[index], index == m.selected, nameWidth, width, innerWidth))
	}

	hint := truncate("↑↓ select · tab complete · enter run · esc close", innerWidth)
	rows = append(rows, padSurface(menuHint.Render(hint), lipgloss.Width(hint), width))
	rows = append(rows, blank)
	return strings.Join(rows, "\n")
}

func (m Menu) renderRow(command Command, selected bool, nameWidth, width, innerWidth int) string {
	name := "/" + command.Name
	descriptionWidth := max(1, innerWidth-nameWidth-4)
	description := truncate(command.Description, descriptionWidth)
	gutter := strings.Repeat(" ", menuHorizontalPadding)

	if selected {
		raw := padRight(name, nameWidth) + "  " + description
		raw = padRight(raw, max(0, innerWidth-2))
		return menuSelected.Render(gutter) +
			menuAccent.Render("▌") +
			menuSelected.Render(" "+raw) +
			menuSelected.Render(gutter)
	}

	padding := max(0, nameWidth-lipgloss.Width(name)) + 2
	line := menuSurface.Render(gutter+"  ") +
		menuCommand.Render(name) +
		menuSurface.Render(strings.Repeat(" ", padding)) +
		menuHint.Render(description)
	used := 2 + nameWidth + 2 + lipgloss.Width(description)
	line += menuSurface.Render(strings.Repeat(" ", max(0, innerWidth-used)))
	return line + menuSurface.Render(gutter)
}

func padSurface(content string, visibleWidth, width int) string {
	gutter := strings.Repeat(" ", menuHorizontalPadding)
	remaining := max(0, width-menuHorizontalPadding*2-visibleWidth)
	return menuSurface.Render(gutter) +
		content +
		menuSurface.Render(strings.Repeat(" ", remaining)+gutter)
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
