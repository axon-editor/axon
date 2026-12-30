// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package question

import (
	"fmt"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript/surface"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
)

// View renders one prompt at a time so multi-question requests stay readable in
// a small terminal. The app advances only after an explicit Enter, which keeps
// a stray key from submitting the next prompt.
func View(request client.QuestionRequest, promptIndex, selected int, selectedOptions map[int]bool, input string, width, height int) string {
	width = max(1, width)
	height = max(1, height)
	if promptIndex < 0 || promptIndex >= len(request.Questions) {
		return ""
	}
	prompt := request.Questions[promptIndex]
	lines := []string{
		theme.Header.Render("Axon needs an answer") + theme.ToolMeta.Render(fmt.Sprintf("  %d/%d", promptIndex+1, len(request.Questions))),
		"",
		theme.ToolName.Render(prompt.Header),
		surface.Sanitize(prompt.Question),
		"",
	}
	if len(prompt.Options) == 0 {
		lines = append(lines, theme.ToolMeta.Render("Answer: "+input))
	} else {
		for index, option := range prompt.Options {
			marker := "  "
			if prompt.Multiple {
				marker = "[ ] "
				if selectedOptions[index] {
					marker = "[x] "
				}
			} else if index == selected {
				marker = "> "
			}
			lines = append(lines, marker+option.Label)
			if option.Description != "" && index == selected {
				lines = append(lines, "    "+theme.ToolMeta.Render(option.Description))
			}
		}
		if prompt.Custom {
			lines = append(lines, "", theme.ToolMeta.Render("Custom: "+input))
		}
	}
	lines = append(lines, "", theme.ToolMeta.Render(Hints(request, promptIndex)))
	rows := surface.BlockAccent(lines, width, theme.ToolSurface, theme.ToolAccent)
	if len(rows) > height {
		rows = rows[:height]
	}
	return strings.Join(rows, "\n")
}

// Hints reports the keys for the active prompt. The app uses the same text in
// its bottom shortcut row so the composer hints do not claim Enter sends.
func Hints(request client.QuestionRequest, promptIndex int) string {
	if promptIndex < 0 || promptIndex >= len(request.Questions) {
		return ""
	}
	hint := "↑/↓ choose · Enter answer · Esc skip"
	if request.Questions[promptIndex].Multiple {
		hint = "↑/↓ choose · Space toggle · Enter answer · Esc skip"
	}
	return hint
}
