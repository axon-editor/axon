// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package interaction

import (
	"strings"
	"testing"

	"github.com/charmbracelet/x/ansi"
)

func TestSelectionExtractsAndHighlightsCells(t *testing.T) {
	view := strings.Join([]string{
		"header",
		"alpha beta",
		"second line",
	}, "\n")

	var selection Selection
	selection.Begin(Point{X: 6, Y: 1})
	selection.Extend(Point{X: 3, Y: 2})

	if got := selection.Extract(view); got != "beta\nseco" {
		t.Fatalf("selected text = %q", got)
	}
	highlighted := selection.Highlight(view)
	if !strings.Contains(highlighted, selectionOn) {
		t.Fatalf("selection highlight was not applied:\n%q", highlighted)
	}
	if got := ansi.Strip(highlighted); got != view {
		t.Fatalf("highlight changed visible text:\n%s", got)
	}
}

func TestTargetsPreferLastAddedRegion(t *testing.T) {
	var targets Targets
	targets.Add(Target{Action: "transcript", Y: 2, Width: 20, Height: 3})
	targets.Add(Target{Action: "panel", Y: 3, Width: 20, Height: 1})

	if target, ok := targets.Hit(4, 3); !ok || target.Action != "panel" {
		t.Fatalf("panel hit = %#v, %t", target, ok)
	}
	if target, ok := targets.Hit(4, 4); !ok || target.Action != "transcript" {
		t.Fatalf("transcript hit = %#v, %t", target, ok)
	}
	if _, ok := targets.Hit(4, 10); ok {
		t.Fatal("hit outside all regions")
	}
}
