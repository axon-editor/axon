// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package slash

import (
	"sort"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/fuzzy"
)

const (
	descriptionPenalty = 500
	maxVisibleCommands = 6
)

type Command struct {
	Name        string
	Description string
	// Aliases are alternate names the menu can match. They do not appear in the
	// list, so the canonical command stays the one the user learns.
	Aliases []string
}

// Menu keeps the filtered command list and the highlighted row. Filtering the
// catalog here means the composer only has to supply the raw text after the
// slash, not parse it into a query itself.
type Menu struct {
	commands []Command
	selected int
}

func New(commands []Command, query string) Menu {
	query = strings.TrimSpace(strings.TrimPrefix(query, "/"))
	if query == "" {
		return Menu{commands: commands}
	}

	type candidate struct {
		command Command
		score   int
		index   int
	}
	candidates := make([]candidate, 0, len(commands))
	for index, command := range commands {
		score, ok := commandScore(command, query)
		if !ok {
			continue
		}
		candidates = append(candidates, candidate{
			command: command,
			score:   score,
			index:   index,
		})
	}
	sort.SliceStable(candidates, func(left, right int) bool {
		if candidates[left].score != candidates[right].score {
			return candidates[left].score > candidates[right].score
		}
		return candidates[left].index < candidates[right].index
	})

	filtered := make([]Command, 0, len(candidates))
	for _, result := range candidates {
		filtered = append(filtered, result.command)
	}
	return Menu{commands: filtered}
}

// commandScore prefers a name or alias hit over a description hit. Without the
// penalty a query like "new" could rank a description containing the word
// above the command actually named new.
func commandScore(command Command, query string) (int, bool) {
	best := -1
	for _, field := range append([]string{command.Name}, command.Aliases...) {
		if score, ok := fuzzy.Score(query, field); ok && score > best {
			best = score
		}
	}
	if best >= 0 {
		return best, true
	}
	if score, ok := fuzzy.Score(query, command.Description); ok {
		return score - descriptionPenalty, true
	}
	return 0, false
}

func (m *Menu) Move(delta int) {
	if len(m.commands) == 0 {
		return
	}
	m.selected = (m.selected + delta + len(m.commands)) % len(m.commands)
}

func (m Menu) Selected() (Command, bool) {
	if len(m.commands) == 0 {
		return Command{}, false
	}
	return m.commands[m.selected], true
}

func (m Menu) Len() int {
	return len(m.commands)
}

func (m Menu) VisibleRange() (int, int) {
	visible := m.Len()
	if visible > maxVisibleCommands {
		visible = maxVisibleCommands
	}
	start := 0
	if visible > 0 && m.selected >= visible {
		start = m.selected - visible + 1
	}
	return start, visible
}

// ClickRow is one visible command row relative to the rendered menu.
type ClickRow struct {
	Row  int
	Name string
}

func (m Menu) ClickRows() []ClickRow {
	start, visible := m.VisibleRange()
	rows := make([]ClickRow, 0, visible)
	for offset := 0; offset < visible && start+offset < len(m.commands); offset++ {
		rows = append(rows, ClickRow{
			Row:  menuCommandStartRow + offset,
			Name: m.commands[start+offset].Name,
		})
	}
	return rows
}

func (m Menu) Height() int {
	visible := m.Len()
	if visible > maxVisibleCommands {
		visible = maxVisibleCommands
	}
	if visible < 1 {
		visible = 1
	}
	// Two top spacing rows, header, command rows, hints, and one bottom row.
	return visible + 5
}
