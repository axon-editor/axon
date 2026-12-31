// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package theme

import (
	"testing"

	"github.com/charmbracelet/lipgloss"
)

func TestActivePaletteFollowsBackgroundDetection(t *testing.T) {
	t.Cleanup(func() {
		lipgloss.SetHasDarkBackground(true)
	})

	lipgloss.SetHasDarkBackground(true)
	if active := Active(); active.Text != darkPalette.Text {
		t.Fatalf("dark terminal text = %q, want %q", active.Text, darkPalette.Text)
	}

	lipgloss.SetHasDarkBackground(false)
	light := Active()
	if light.Text == darkPalette.Text {
		t.Fatal("light terminal kept the dark text colour")
	}
	if light.Text != lightPalette.Text {
		t.Fatalf("light terminal text = %q, want %q", light.Text, lightPalette.Text)
	}
	if UserSurface() != lipgloss.Color(lightPalette.UserSurface) {
		t.Fatalf("light user surface = %q", UserSurface())
	}
}

func TestThemeEnvironmentOverride(t *testing.T) {
	t.Cleanup(func() {
		lipgloss.SetHasDarkBackground(true)
	})

	t.Setenv("AXON_TUI_THEME", "light")
	Detect()
	if IsDark() {
		t.Fatal("AXON_TUI_THEME=light did not select the light palette")
	}

	t.Setenv("AXON_TUI_THEME", "dark")
	Detect()
	if !IsDark() {
		t.Fatal("AXON_TUI_THEME=dark did not select the dark palette")
	}
}
