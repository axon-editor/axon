// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package theme

import "github.com/charmbracelet/lipgloss"

// Shared dark palette values. Keep these hex strings here because older theme
// consumers and tests still reference them; the adaptive styles below select
// between the dark and light palettes at render time.
const (
	HexCyan                = "#75d1ff"
	HexTeal                = "#4fd1c5"
	HexGreen               = "#a6e3a1"
	HexMuted               = "#586478"
	HexText                = "#c8d0e0"
	HexBright              = "#e6edf8"
	HexError               = "#ff7f9f"
	HexUserSurface         = "#111a28"
	HexCodeSurface         = "#080c12"
	HexInlineSurface       = "#1b2432"
	HexToolSurface         = "#0b1118"
	HexPanelSurface        = "#2b2d30"
	HexPanelText           = "#f1f3f5"
	HexPanelMuted          = "#a8b0b8"
	HexPanelAccent         = "#7dd3fc"
	HexPanelSelected       = "#3f4348"
	HexPanelSelectedText   = "#ffffff"
	HexPanelSelectedAccent = "#67e8f9"
)

// Adaptive colours resolve from the terminal background detected before the
// program starts, so the same styles stay readable on dark and light themes.
var (
	Cyan = adaptive(lightPalette.Cyan, darkPalette.Cyan)
	Teal = adaptive(lightPalette.Teal, darkPalette.Teal)
)

var (
	Header         = lipgloss.NewStyle().Bold(true).Foreground(adaptive(lightPalette.Cyan, darkPalette.Cyan))
	Subtle         = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Muted, darkPalette.Muted))
	Foreground     = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Text, darkPalette.Text))
	Error          = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Error, darkPalette.Error))
	Prompt         = lipgloss.NewStyle().Bold(true).Foreground(adaptive(lightPalette.Cyan, darkPalette.Cyan))
	CircuitBorder  = lipgloss.NewStyle().Foreground(adaptive(lightPalette.CircuitBorder, darkPalette.CircuitBorder))
	Status         = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Muted, darkPalette.Muted))
	StatusActive   = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Teal, darkPalette.Teal))
	Thinking       = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Muted, darkPalette.Muted)).Italic(true)
	ThinkingHead   = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Teal, darkPalette.Teal)).Italic(true)
	PickerSelected = lipgloss.NewStyle().
			Background(adaptive(lightPalette.PickerSelectedSurface, darkPalette.PickerSelectedSurface)).
			Foreground(adaptive(lightPalette.Cyan, darkPalette.Cyan))
	AxonCyan   = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Cyan, darkPalette.Cyan))
	AxonTeal   = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Teal, darkPalette.Teal))
	AxonGreen  = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Green, darkPalette.Green))
	Cursor     = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Cyan, darkPalette.Cyan))
	ToolName   = lipgloss.NewStyle().Bold(true).Foreground(adaptive(lightPalette.Teal, darkPalette.Teal))
	ToolMeta   = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Muted, darkPalette.Muted))
	ToolOK     = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Green, darkPalette.Green))
	ToolError  = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Error, darkPalette.Error))
	ToolActive = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Cyan, darkPalette.Cyan))
	ToolResult = lipgloss.NewStyle().Foreground(adaptive(lightPalette.Text, darkPalette.Text))
	// Shared surfaces for floating panels and the composer.
	PanelSurface  = lipgloss.NewStyle().Background(adaptive(lightPalette.PanelSurface, darkPalette.PanelSurface))
	PanelText     = PanelSurface.Foreground(adaptive(lightPalette.PanelText, darkPalette.PanelText))
	PanelTitle    = PanelText.Bold(true)
	PanelAccent   = PanelSurface.Bold(true).Foreground(adaptive(lightPalette.PanelAccent, darkPalette.PanelAccent))
	PanelHint     = PanelSurface.Foreground(adaptive(lightPalette.PanelMuted, darkPalette.PanelMuted))
	PanelSelected = lipgloss.NewStyle().
			Background(adaptive(lightPalette.PanelSelected, darkPalette.PanelSelected)).
			Foreground(adaptive(lightPalette.PanelSelectedText, darkPalette.PanelSelectedText)).
			Bold(true)
	PanelSelectedAccent = lipgloss.NewStyle().
				Background(adaptive(lightPalette.PanelSelected, darkPalette.PanelSelected)).
				Foreground(adaptive(lightPalette.PanelSelectedAccent, darkPalette.PanelSelectedAccent)).
				Bold(true)
)

// The approval panel is the only remaining surface. The transcript itself is
// plain text so it reads like a terminal agent, not a web chat panel. Glamour
// and block surfaces take concrete lipgloss colours, so these helpers resolve
// the active palette at call time instead of freezing the dark tokens.
func UserSurface() lipgloss.Color {
	return lipgloss.Color(Active().UserSurface)
}

func ToolSurface() lipgloss.Color {
	return lipgloss.Color(Active().ToolSurface)
}

func ToolAccent() lipgloss.Color {
	return lipgloss.Color(Active().Cyan)
}
