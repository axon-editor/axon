// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package slash

import (
	"fmt"
	"strings"
	"testing"

	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"
)

func TestMenuFiltersAndSelects(t *testing.T) {
	menu := New([]Command{
		{Name: "model", Description: "Choose the active model"},
		{Name: "new", Description: "Start a new conversation"},
		{Name: "status", Description: "Show session details"},
	}, "mo")

	if menu.Len() != 1 {
		t.Fatalf("filtered commands = %d", menu.Len())
	}
	command, ok := menu.Selected()
	if !ok || command.Name != "model" {
		t.Fatalf("selected command = %#v", command)
	}
	view := ansi.Strip(menu.View(80))
	for _, expected := range []string{"Commands", "/model", "Choose the active model", "enter run"} {
		if !strings.Contains(view, expected) {
			t.Fatalf("slash menu is missing %q:\n%s", expected, view)
		}
	}
}

func TestMenuMovesAndWraps(t *testing.T) {
	menu := New([]Command{{Name: "a"}, {Name: "b"}}, "")
	menu.Move(-1)
	command, _ := menu.Selected()
	if command.Name != "b" {
		t.Fatalf("wrapped selection = %q", command.Name)
	}
	if menu.Height() != 7 {
		t.Fatalf("menu height = %d", menu.Height())
	}
}

func TestMenuScrollingKeepsSelectionVisible(t *testing.T) {
	commands := make([]Command, 0, 8)
	for index := 1; index <= 8; index++ {
		commands = append(commands, Command{
			Name:        fmt.Sprintf("cmd%d", index),
			Description: "Run command",
		})
	}
	menu := New(commands, "")
	for step := 0; step < 7; step++ {
		menu.Move(1)
	}

	view := ansi.Strip(menu.View(80))
	lines := strings.Split(view, "\n")
	if len(lines) != menu.Height() {
		t.Fatalf("view lines = %d, height = %d", len(lines), menu.Height())
	}
	for index, line := range lines {
		if lipgloss.Width(line) != 80 {
			t.Fatalf("line %d width = %d, want 80: %q", index, lipgloss.Width(line), line)
		}
	}
	if strings.TrimSpace(lines[0]) != "" ||
		strings.TrimSpace(lines[len(lines)-1]) != "" {
		t.Fatalf("menu is missing top/bottom spacing:\n%s", view)
	}
	for _, expected := range []string{"Commands 8/8", "▌ /cmd8", "enter run"} {
		if !strings.Contains(view, expected) {
			t.Fatalf("scrolled menu is missing %q:\n%s", expected, view)
		}
	}
	for _, unexpected := range []string{"/cmd1 ", "▟", "▙", "▜", "▛"} {
		if strings.Contains(view, unexpected) {
			t.Fatalf("menu unexpectedly contains %q:\n%s", unexpected, view)
		}
	}
}

func TestMenuFuzzyMatchesAbbreviations(t *testing.T) {
	commands := []Command{
		{Name: "resume", Description: "Resume a saved conversation"},
		{Name: "model", Description: "Choose the active model"},
		{Name: "status", Description: "Show session details"},
	}

	for query, expected := range map[string]string{
		"rsm": "resume",
		"mdl": "model",
		"sts": "status",
	} {
		menu := New(commands, query)
		command, ok := menu.Selected()
		if !ok || command.Name != expected {
			t.Fatalf("query %q selected %#v", query, command)
		}
	}
}

func TestMenuMatchesAliasesAndDescriptions(t *testing.T) {
	commands := []Command{
		{Name: "select", Description: "Enter selection mode for copy", Aliases: []string{"copy"}},
		{Name: "status", Description: "Show session details", Aliases: []string{"info"}},
	}

	alias := New(commands, "copy")
	if command, ok := alias.Selected(); !ok || command.Name != "select" {
		t.Fatalf("alias selected %#v", command)
	}

	description := New(commands, "details")
	if command, ok := description.Selected(); !ok || command.Name != "status" {
		t.Fatalf("description selected %#v", command)
	}
}

func TestMenuPrefersTheCommandNameOverItsDescription(t *testing.T) {
	menu := New([]Command{
		{Name: "model", Description: "Choose the active model"},
		{Name: "new", Description: "Start a new model conversation"},
	}, "new")
	command, ok := menu.Selected()
	if !ok || command.Name != "new" {
		t.Fatalf("name match did not win: %#v", command)
	}
}
