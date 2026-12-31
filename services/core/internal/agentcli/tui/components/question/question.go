// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package question

import (
	"fmt"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript/surface"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/charmbracelet/x/ansi"
)

// HitAction is one clickable span inside the question card. Row and X are
// relative to the rendered View so the app can translate them to screen cells.
type HitAction struct {
	Kind   string
	Option int
	Row    int
	X      int
	Width  int
}

type promptLayout struct {
	lines      []string
	optionRows []int
}

func buildPromptLayout(
	request client.QuestionRequest,
	promptIndex, selected int,
	selectedOptions map[int]bool,
	input string,
) promptLayout {
	prompt := request.Questions[promptIndex]
	lines := []string{
		theme.Header.Render("Axon needs an answer") + theme.ToolMeta.Render(fmt.Sprintf("  %d/%d", promptIndex+1, len(request.Questions))),
		"",
		theme.ToolName.Render(prompt.Header),
		surface.Sanitize(prompt.Question),
		"",
	}
	optionRows := make([]int, len(prompt.Options))
	if len(prompt.Options) == 0 {
		lines = append(lines, theme.ToolMeta.Render("Answer: "+input))
	} else {
		for index, option := range prompt.Options {
			optionRows[index] = len(lines)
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
	return promptLayout{lines: lines, optionRows: optionRows}
}

// View renders one prompt at a time so multi-question requests stay readable in
// a small terminal. The app advances only after an explicit Enter, which keeps
// a stray key from submitting the next prompt.
func View(request client.QuestionRequest, promptIndex, selected int, selectedOptions map[int]bool, input string, width, height int) string {
	width = max(1, width)
	height = max(1, height)
	if promptIndex < 0 || promptIndex >= len(request.Questions) {
		return ""
	}
	layout := buildPromptLayout(request, promptIndex, selected, selectedOptions, input)
	rows := surface.BlockAccent(
		layout.lines,
		width,
		theme.ToolSurface(),
		theme.ToolAccent(),
	)
	if len(rows) > height {
		rows = rows[:height]
	}
	return strings.Join(rows, "\n")
}

// HitActions reports clickable option rows and the submit/skip hint spans.
func HitActions(
	request client.QuestionRequest,
	promptIndex, selected int,
	selectedOptions map[int]bool,
	input string,
	width, height int,
) []HitAction {
	if promptIndex < 0 || promptIndex >= len(request.Questions) {
		return nil
	}
	width = max(1, width)
	height = max(1, height)
	layout := buildPromptLayout(request, promptIndex, selected, selectedOptions, input)
	actions := make([]HitAction, 0, len(layout.optionRows)+2)
	for option, rawRow := range layout.optionRows {
		row := rawRow + 1
		if row >= height {
			continue
		}
		actions = append(actions, HitAction{
			Kind:   "option",
			Option: option,
			Row:    row,
			X:      0,
			Width:  width,
		})
	}
	hintRow := len(layout.lines)
	if hintRow >= height {
		return actions
	}
	hint := Hints(request, promptIndex)
	for _, span := range []struct {
		kind  string
		label string
	}{
		{kind: "submit", label: "Enter answer"},
		{kind: "skip", label: "Esc skip"},
	} {
		index := strings.Index(hint, span.label)
		if index < 0 {
			continue
		}
		actions = append(actions, HitAction{
			Kind:  span.kind,
			Row:   hintRow,
			X:     surface.PaddingX + ansi.StringWidth(hint[:index]),
			Width: len(span.label),
		})
	}
	return actions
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
