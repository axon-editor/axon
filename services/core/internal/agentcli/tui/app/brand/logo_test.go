// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package brand

import (
	"strings"
	"testing"

	"github.com/charmbracelet/x/ansi"
)

func TestRenderCentersWordmark(t *testing.T) {
	rendered := ansi.Strip(Render(80, 20))
	lines := strings.Split(rendered, "\n")
	if len(lines) != 20 {
		t.Fatalf("rendered lines = %d", len(lines))
	}
	if !strings.Contains(rendered, "█████╗") || !strings.Contains(rendered, "╚═╝") {
		t.Fatalf("wordmark missing from render:\n%s", rendered)
	}
	topPad := 0
	for topPad < len(lines) && lines[topPad] == "" {
		topPad++
	}
	if topPad == 0 {
		t.Fatalf("wordmark is not vertically centered:\n%s", rendered)
	}
	leading := len(artwork[0]) - len(strings.TrimLeft(artwork[0], " "))
	offset := (80-artWidth)/2 + leading
	if !strings.HasPrefix(lines[topPad], strings.Repeat(" ", offset)) ||
		strings.HasPrefix(lines[topPad], strings.Repeat(" ", offset+1)) {
		t.Fatalf("unexpected horizontal offset: %q", lines[topPad])
	}
}

func TestRenderWordmarkReturnsCenteredArtworkOnly(t *testing.T) {
	rendered := ansi.Strip(RenderWordmark(80))
	lines := strings.Split(rendered, "\n")
	if len(lines) != len(artwork) {
		t.Fatalf("wordmark lines = %d, want %d", len(lines), len(artwork))
	}
	if !strings.Contains(rendered, "█████╗") || !strings.Contains(rendered, "╚═╝") {
		t.Fatalf("wordmark missing from render:\n%s", rendered)
	}
	leading := len(artwork[0]) - len(strings.TrimLeft(artwork[0], " "))
	offset := (80-artWidth)/2 + leading
	if !strings.HasPrefix(lines[0], strings.Repeat(" ", offset)) ||
		strings.HasPrefix(lines[0], strings.Repeat(" ", offset+1)) {
		t.Fatalf("unexpected horizontal offset: %q", lines[0])
	}
}

func TestRenderAddsTaglineAndFitsNarrowTerminal(t *testing.T) {
	wide := ansi.Strip(Render(80, 20))
	if !strings.Contains(wide, "Terminal agent for your workspace") {
		t.Fatalf("empty state is missing its tagline:\n%s", wide)
	}

	narrow := ansi.Strip(Render(24, 20))
	if !strings.Contains(narrow, "AXON") || !strings.Contains(narrow, "Terminal agent") {
		t.Fatalf("narrow empty state is missing compact mark or tagline:\n%s", narrow)
	}
	for index, line := range strings.Split(narrow, "\n") {
		if ansi.StringWidth(line) > 24 {
			t.Fatalf("narrow empty state line %d exceeds 24 columns: %q", index, line)
		}
	}
}

func TestRenderAnchoredKeepsWordmarkRowWhenPanelShrinksViewport(t *testing.T) {
	full := strings.Split(ansi.Strip(RenderAnchored(80, 34, 34)), "\n")
	shrunk := strings.Split(ansi.Strip(RenderAnchored(80, 22, 34)), "\n")
	fullRow := -1
	shrunkRow := -1
	for index, line := range full {
		if strings.Contains(line, "█████╗") {
			fullRow = index
			break
		}
	}
	for index, line := range shrunk {
		if strings.Contains(line, "█████╗") {
			shrunkRow = index
			break
		}
	}
	if fullRow < 0 || fullRow != shrunkRow {
		t.Fatalf("wordmark moved from row %d to %d", fullRow, shrunkRow)
	}
}
