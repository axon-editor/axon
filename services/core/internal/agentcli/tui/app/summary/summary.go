// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package summary

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/app/brand"
	appusage "github.com/GordenArcher/axon-core/internal/agentcli/tui/app/usage"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
)

const (
	defaultWidth       = 80
	maxContentWidth    = 72
	minContentWidth    = 24
	fieldLabelWidth    = 10
	maxToolBreakdown   = 6
	defaultToolName    = "tool"
	defaultSessionName = "New conversation"
)

type Input struct {
	Title     string
	SessionID string
	Model     string
	Workspace string
	Duration  time.Duration
	Messages  []components.Message
	Usage     *client.UsageInfo
}

type toolCount struct {
	name  string
	count int
}

type conversationStats struct {
	prompts    int
	replies    int
	tools      int
	toolCounts []toolCount
}

// Render prints the persistent farewell left in the user's terminal after the
// TUI alternate screen closes. It uses only data already available in memory so
// quitting never waits on a database or provider request.
func Render(input Input, width int) string {
	if width <= 0 {
		width = defaultWidth
	}
	contentWidth := min(max(width-4, minContentWidth), maxContentWidth)
	if contentWidth > width {
		contentWidth = width
	}
	leftPad := strings.Repeat(" ", max(0, (width-contentWidth)/2))
	stats := summarize(input.Messages)
	hasConversation := stats.prompts > 0 || stats.replies > 0 || stats.tools > 0

	lines := []string{brand.RenderWordmark(width), ""}
	if hasConversation {
		heading := "Session saved"
		if title := displayTitle(input.Title); title != "" {
			heading += " · " + title
		}
		lines = append(lines, leftPad+theme.Header.Render(truncate(heading, contentWidth)))
	} else {
		lines = append(lines, leftPad+theme.Header.Render("Session closed"))
	}
	lines = append(lines, "")

	appendRow := func(label, value string) {
		if strings.TrimSpace(value) == "" {
			return
		}
		valueWidth := max(contentWidth-fieldLabelWidth, 1)
		lines = append(
			lines,
			leftPad+theme.Subtle.Render(fmt.Sprintf("%-*s", fieldLabelWidth, label))+
				theme.Foreground.Render(truncate(value, valueWidth)),
		)
	}

	appendRow("Model", input.Model)
	appendRow("Workspace", displayWorkspace(input.Workspace))
	appendRow("Time", formatDuration(input.Duration))
	if hasConversation {
		appendRow("Activity", activityLabel(stats))
		appendRow("Tools", toolsLabel(stats.toolCounts))
	}
	if input.Usage != nil {
		appendRow("Usage", appusage.Label(input.Usage))
	}

	if hasConversation {
		hint := "Resume with: axon resume"
		if sessionID := strings.TrimSpace(input.SessionID); sessionID != "" {
			hint += " " + sessionID
		}
		lines = append(lines, "", leftPad+theme.Subtle.Render(truncate(hint, contentWidth)))
	}

	return strings.Join(lines, "\n")
}

func summarize(messages []components.Message) conversationStats {
	stats := conversationStats{}
	counts := make(map[string]int)
	for _, message := range messages {
		if !message.Thinking && message.Role == "user" {
			stats.prompts++
		}
		if !message.Thinking && message.Role == "assistant" && strings.TrimSpace(message.Content) != "" {
			stats.replies++
		}
		if message.Tool == nil {
			continue
		}
		stats.tools++
		name := strings.TrimSpace(message.Tool.Name)
		if name == "" {
			name = defaultToolName
		}
		counts[name]++
	}

	stats.toolCounts = make([]toolCount, 0, len(counts))
	for name, count := range counts {
		stats.toolCounts = append(stats.toolCounts, toolCount{name: name, count: count})
	}
	sort.Slice(stats.toolCounts, func(left, right int) bool {
		if stats.toolCounts[left].count != stats.toolCounts[right].count {
			return stats.toolCounts[left].count > stats.toolCounts[right].count
		}
		return stats.toolCounts[left].name < stats.toolCounts[right].name
	})
	return stats
}

func displayTitle(title string) string {
	trimmed := strings.TrimSpace(title)
	if trimmed == "" || trimmed == defaultSessionName {
		return ""
	}
	return trimmed
}

func activityLabel(stats conversationStats) string {
	parts := make([]string, 0, 3)
	if stats.prompts > 0 {
		parts = append(parts, plural(stats.prompts, "prompt", "prompts"))
	}
	if stats.replies > 0 {
		parts = append(parts, plural(stats.replies, "reply", "replies"))
	}
	if stats.tools > 0 {
		parts = append(parts, plural(stats.tools, "tool call", "tool calls"))
	}
	return strings.Join(parts, " · ")
}

func toolsLabel(counts []toolCount) string {
	if len(counts) == 0 {
		return ""
	}
	visible := counts
	overflow := 0
	if len(counts) > maxToolBreakdown {
		visible = counts[:maxToolBreakdown]
		overflow = len(counts) - maxToolBreakdown
	}
	parts := make([]string, 0, len(visible)+1)
	for _, entry := range visible {
		parts = append(parts, fmt.Sprintf("%s %d", entry.name, entry.count))
	}
	label := strings.Join(parts, " · ")
	if overflow > 0 {
		label += fmt.Sprintf(" · +%d more", overflow)
	}
	return label
}

func displayWorkspace(workspace string) string {
	trimmed := strings.TrimSpace(workspace)
	if trimmed == "" {
		return ""
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return trimmed
	}
	cleanHome := filepath.Clean(home)
	cleanPath := filepath.Clean(trimmed)
	if cleanPath == cleanHome {
		return "~"
	}
	prefix := cleanHome + string(filepath.Separator)
	if strings.HasPrefix(cleanPath, prefix) {
		return "~" + string(filepath.Separator) + strings.TrimPrefix(cleanPath, prefix)
	}
	return trimmed
}

func formatDuration(duration time.Duration) string {
	if duration < 0 {
		duration = 0
	}
	totalSeconds := int64(duration.Round(time.Second) / time.Second)
	if totalSeconds < 60 {
		return fmt.Sprintf("%ds", totalSeconds)
	}
	hours := totalSeconds / 3600
	minutes := (totalSeconds % 3600) / 60
	seconds := totalSeconds % 60
	if hours > 0 {
		if minutes > 0 {
			return fmt.Sprintf("%dh %dm", hours, minutes)
		}
		return fmt.Sprintf("%dh", hours)
	}
	if seconds == 0 {
		return fmt.Sprintf("%dm", minutes)
	}
	return fmt.Sprintf("%dm %ds", minutes, seconds)
}

func plural(count int, singular, pluralLabel string) string {
	if count == 1 {
		return fmt.Sprintf("1 %s", singular)
	}
	return fmt.Sprintf("%d %s", count, pluralLabel)
}

func truncate(value string, width int) string {
	if width <= 0 {
		return ""
	}
	runes := []rune(value)
	if len(runes) <= width {
		return value
	}
	if width == 1 {
		return "…"
	}
	return string(runes[:width-1]) + "…"
}
