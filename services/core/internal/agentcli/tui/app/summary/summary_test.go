// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package summary

import (
	"strings"
	"testing"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components"
	"github.com/charmbracelet/x/ansi"
)

func TestRenderShowsSessionRecapAndUsage(t *testing.T) {
	messages := make([]components.Message, 0, 16)
	for range 4 {
		messages = append(messages, components.Message{Role: "user", Content: "prompt"})
	}
	for range 5 {
		messages = append(messages, components.Message{Role: "assistant", Content: "reply"})
	}
	messages = append(messages, components.Message{Role: "assistant", Thinking: true, Content: "thought"})
	messages = append(messages,
		components.Message{Tool: &components.Tool{Name: "read_file"}},
		components.Message{Tool: &components.Tool{Name: "read_file"}},
		components.Message{Tool: &components.Tool{Name: "read_file"}},
		components.Message{Tool: &components.Tool{Name: "read_file"}},
		components.Message{Tool: &components.Tool{Name: "write_file"}},
		components.Message{Tool: &components.Tool{Name: "write_file"}},
		components.Message{Tool: &components.Tool{Name: "run_command"}},
	)

	rendered := ansi.Strip(Render(Input{
		Title:     "Fix parser bug",
		SessionID: "session-123",
		Model:     "axon-code",
		Workspace: "/tmp/axon",
		Duration:  3*time.Minute + 12*time.Second,
		Messages:  messages,
		Usage: &client.UsageInfo{
			InputTokens:      12_400,
			OutputTokens:     300,
			CostUSD:          0.0042,
			ContextMeasured:  34_000,
			ContextLimit:     100_000,
			ContextEstimated: true,
		},
	}, 100))

	for _, expected := range []string{
		"█████╗",
		"Session saved · Fix parser bug",
		"Model",
		"axon-code",
		"Workspace",
		"/tmp/axon",
		"3m 12s",
		"4 prompts · 5 replies · 7 tool calls",
		"read_file 4 · write_file 2 · run_command 1",
		"12.4k↑ 300↓ · ctx ~34% · $0.0042",
		"Resume with: axon resume session-123",
	} {
		if !strings.Contains(rendered, expected) {
			t.Fatalf("summary is missing %q:\n%s", expected, rendered)
		}
	}
	if strings.Contains(rendered, "thought") {
		t.Fatalf("thinking block leaked into summary counts:\n%s", rendered)
	}
}

func TestRenderEmptySessionHidesConversationDetails(t *testing.T) {
	rendered := ansi.Strip(Render(Input{
		Title:     "New conversation",
		Model:     "axon-code",
		Workspace: "/tmp/axon",
		Duration:  45 * time.Second,
	}, 80))

	for _, expected := range []string{
		"█████╗",
		"Session closed",
		"axon-code",
		"/tmp/axon",
		"45s",
	} {
		if !strings.Contains(rendered, expected) {
			t.Fatalf("empty summary is missing %q:\n%s", expected, rendered)
		}
	}
	for _, unwanted := range []string{
		"Session saved",
		"Activity",
		"Tools",
		"Usage",
		"Resume with",
	} {
		if strings.Contains(rendered, unwanted) {
			t.Fatalf("empty summary unexpectedly contains %q:\n%s", unwanted, rendered)
		}
	}
}

func TestFormatDurationAndToolOverflow(t *testing.T) {
	cases := map[time.Duration]string{
		0:                             "0s",
		9 * time.Second:               "9s",
		time.Minute:                   "1m",
		2*time.Minute + 5*time.Second: "2m 5s",
		time.Hour:                     "1h",
		time.Hour + 4*time.Minute:     "1h 4m",
	}
	for duration, expected := range cases {
		if actual := formatDuration(duration); actual != expected {
			t.Fatalf("formatDuration(%v) = %q, want %q", duration, actual, expected)
		}
	}

	counts := []toolCount{
		{name: "one", count: 9},
		{name: "two", count: 8},
		{name: "three", count: 7},
		{name: "four", count: 6},
		{name: "five", count: 5},
		{name: "six", count: 4},
		{name: "seven", count: 3},
	}
	label := toolsLabel(counts)
	if !strings.Contains(label, "one 9") || !strings.Contains(label, "+1 more") {
		t.Fatalf("tool breakdown overflow = %q", label)
	}
}
