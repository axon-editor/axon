// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package app

import (
	"strings"
	"testing"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components"
	"github.com/charmbracelet/x/ansi"
)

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
