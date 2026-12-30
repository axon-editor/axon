// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package composer

import "testing"

func TestSlashMenuFiltersCommands(t *testing.T) {
	state := New()
	if changed := state.SetValue("/mo"); !changed {
		t.Fatal("opening the slash menu did not report a layout change")
	}
	if !state.Open {
		t.Fatal("slash menu did not open")
	}
	command, ok := state.SelectedCommand()
	if !ok || command.Name != "models" {
		t.Fatalf("selected command = %#v", command)
	}
}

func TestSlashMenuClosesForArguments(t *testing.T) {
	state := New()
	state.SetValue("/models")
	if !state.Open {
		t.Fatal("slash menu did not open for a bare command")
	}
	state.SetValue("/models sonnet")
	if state.Open {
		t.Fatal("slash menu stayed open once arguments were typed")
	}
}

func TestSlashMenuKeepsLegacyModelAlias(t *testing.T) {
	state := New()
	state.SetValue("/model")
	command, ok := state.SelectedCommand()
	if !ok || command.Name != "models" {
		t.Fatalf("legacy alias selected %#v", command)
	}
}

func TestSlashMenuClosesForUnknownCommand(t *testing.T) {
	state := New()
	state.SetValue("/zzz")
	if state.Open {
		t.Fatal("slash menu opened with no matching command")
	}
}

func TestSlashMenuMovesBetweenCommands(t *testing.T) {
	state := New()
	state.SetValue("/")
	first, ok := state.SelectedCommand()
	if !ok {
		t.Fatal("slash menu had no first command")
	}
	state.MoveMenu(1)
	second, ok := state.SelectedCommand()
	if !ok || second.Name == first.Name {
		t.Fatalf("moving did not change the command: %#v", second)
	}
}

func TestComposerKeepsOriginalHeight(t *testing.T) {
	state := New()
	if state.Height() != inputHeight {
		t.Fatalf("resting height = %d, want %d", state.Height(), inputHeight)
	}
	state.SetValue("one\ntwo\nthree\nfour")
	if state.Height() != inputHeight {
		t.Fatalf("multiline height = %d, want %d", state.Height(), inputHeight)
	}
	state.Reset()
	if state.Height() != inputHeight {
		t.Fatalf("reset height = %d, want %d", state.Height(), inputHeight)
	}
}

func TestPromptHistoryNavigatesAndReturnsToBlank(t *testing.T) {
	state := New()
	state.Record("first prompt")
	state.Record("second prompt")
	state.MoveHistory(-1)
	if state.Value() != "second prompt" {
		t.Fatalf("latest history value = %q", state.Value())
	}
	state.MoveHistory(-1)
	if state.Value() != "first prompt" {
		t.Fatalf("older history value = %q", state.Value())
	}
	state.MoveHistory(1)
	if state.Value() != "second prompt" {
		t.Fatalf("forward history value = %q", state.Value())
	}
	state.MoveHistory(1)
	if state.Value() != "" {
		t.Fatalf("history did not return to blank input: %q", state.Value())
	}
}
