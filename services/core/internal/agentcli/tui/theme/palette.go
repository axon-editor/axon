// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package theme

import (
	"os"
	"strings"

	"github.com/charmbracelet/lipgloss"
)

// Palette holds the concrete hex tokens the terminal renderer and glamour need.
// Lipgloss styles use adaptive colours, while markdown and block surfaces need
// the active strings directly, so both paths read from this one structure.
type Palette struct {
	Cyan                  string
	Teal                  string
	Green                 string
	Muted                 string
	Text                  string
	Bright                string
	Error                 string
	UserSurface           string
	CodeSurface           string
	InlineSurface         string
	ToolSurface           string
	CircuitBorder         string
	PickerSelectedSurface string
	PanelSurface          string
	PanelText             string
	PanelMuted            string
	PanelAccent           string
	PanelSelected         string
	PanelSelectedText     string
	PanelSelectedAccent   string
}

var darkPalette = Palette{
	Cyan:                  HexCyan,
	Teal:                  HexTeal,
	Green:                 HexGreen,
	Muted:                 HexMuted,
	Text:                  HexText,
	Bright:                HexBright,
	Error:                 HexError,
	UserSurface:           HexUserSurface,
	CodeSurface:           HexCodeSurface,
	InlineSurface:         HexInlineSurface,
	ToolSurface:           HexToolSurface,
	CircuitBorder:         "#222838",
	PickerSelectedSurface: "#151923",
	PanelSurface:          HexPanelSurface,
	PanelText:             HexPanelText,
	PanelMuted:            HexPanelMuted,
	PanelAccent:           HexPanelAccent,
	PanelSelected:         HexPanelSelected,
	PanelSelectedText:     HexPanelSelectedText,
	PanelSelectedAccent:   HexPanelSelectedAccent,
}

// Light tokens follow Axon Parchment's editor and terminal palette. They stay
// dark enough to read on both parchment and white terminal backgrounds so the
// TUI is not tied to the editor's exact light theme.
var lightPalette = Palette{
	Cyan:                  "#0b6678",
	Teal:                  "#14645d",
	Green:                 "#356b2f",
	Muted:                 "#5f5650",
	Text:                  "#282828",
	Bright:                "#111111",
	Error:                 "#9d0308",
	UserSurface:           "#ecdcb3",
	CodeSurface:           "#e8d9b5",
	InlineSurface:         "#ddcca7",
	ToolSurface:           "#ecdcb3",
	CircuitBorder:         "#c8b899",
	PickerSelectedSurface: "#ddcca7",
	PanelSurface:          "#ecdcb3",
	PanelText:             "#282828",
	PanelMuted:            "#5f5650",
	PanelAccent:           "#0b6678",
	PanelSelected:         "#c8b899",
	PanelSelectedText:     "#1a1a1a",
	PanelSelectedAccent:   "#0b6678",
}

// Detect resolves the terminal background before Bubble Tea takes over stdin.
// Doing the OSC query after the program starts would race its input reader, so
// the CLI calls this once at startup and lipgloss then reuses the explicit mode.
func Detect() {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("AXON_TUI_THEME"))) {
	case "light":
		lipgloss.SetHasDarkBackground(false)
		return
	case "dark":
		lipgloss.SetHasDarkBackground(true)
		return
	}
	renderer := lipgloss.NewRenderer(os.Stdout)
	lipgloss.SetHasDarkBackground(renderer.HasDarkBackground())
}

func IsDark() bool {
	return lipgloss.HasDarkBackground()
}

func Active() Palette {
	if IsDark() {
		return darkPalette
	}
	return lightPalette
}

func adaptive(light, dark string) lipgloss.AdaptiveColor {
	return lipgloss.AdaptiveColor{Light: light, Dark: dark}
}
