// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/interaction"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/x/ansi"
)

func TestComposerHistoryNavigatesWhenSlashMenuIsClosed(t *testing.T) {
	model := NewModel("/tmp/axon", "axon-code", nil, false, nil, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 30})
	model = updated.(Model)
	model.composer.Record("first prompt")
	model.composer.Record("second prompt")

	updated, _ = model.Update(tea.KeyMsg{Type: tea.KeyUp})
	model = updated.(Model)
	if model.composer.Value() != "second prompt" {
		t.Fatalf("first history recall = %q", model.composer.Value())
	}
	updated, _ = model.Update(tea.KeyMsg{Type: tea.KeyUp})
	model = updated.(Model)
	if model.composer.Value() != "first prompt" {
		t.Fatalf("older history recall = %q", model.composer.Value())
	}
	updated, _ = model.Update(tea.KeyMsg{Type: tea.KeyDown})
	model = updated.(Model)
	if model.composer.Value() != "second prompt" {
		t.Fatalf("forward history recall = %q", model.composer.Value())
	}

	// A multiline draft keeps the textarea's cursor movement instead of
	// replacing the draft with an older prompt.
	model.composer.SetValue("line one\nline two")
	model.composer.Input.CursorEnd()
	before := model.composer.Value()
	updated, _ = model.Update(tea.KeyMsg{Type: tea.KeyUp})
	model = updated.(Model)
	if model.composer.Value() != before {
		t.Fatalf("history replaced multiline draft with %q", model.composer.Value())
	}
}

func TestCopyStatusRestoresPreviousStatus(t *testing.T) {
	model := NewModel("/tmp/axon", "axon-code", nil, false, nil, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 30})
	model = updated.(Model)
	model.status = "Working..."

	model.selection.Begin(interaction.Point{X: 0, Y: 0})
	model.selection.Extend(interaction.Point{X: 3, Y: 0})
	updated, _ = model.handleMouse(tea.MouseMsg{
		Action: tea.MouseActionRelease,
		Button: tea.MouseButtonLeft,
		X:      3,
		Y:      0,
	})
	model = updated.(Model)
	if model.status != copyStatus {
		t.Fatalf("status after copy = %q, want %q", model.status, copyStatus)
	}

	updated, _ = model.Update(copyNoticeExpiredMsg{seq: model.copyNoticeSeq})
	model = updated.(Model)
	if model.status != "Working..." {
		t.Fatalf("status after notice timeout = %q, want prior status", model.status)
	}
}

func TestFarewellUsesRunDurationAndConversation(t *testing.T) {
	now := time.Now()
	model := NewModel("/tmp/axon", "axon-code", nil, false, nil, "", "")
	model.width = 80
	model.startedAt = now.Add(-90 * time.Second)
	model.session.Title = "Fix parser bug"
	model.conversation.Messages = []components.Message{
		{Role: "user", Content: "Fix parser bug"},
		{Role: "assistant", Content: "Done"},
	}

	rendered := ansi.Strip(model.Farewell(now))
	for _, expected := range []string{
		"█████╗",
		"Session saved · Fix parser bug",
		"1 prompt · 1 reply",
		"1m 30s",
		"/tmp/axon",
		"Resume with: axon resume " + model.session.ID,
	} {
		if !strings.Contains(rendered, expected) {
			t.Fatalf("farewell is missing %q:\n%s", expected, rendered)
		}
	}
}
