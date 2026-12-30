// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package interaction

import tea "github.com/charmbracelet/bubbletea"

// Target describes one clickable screen rectangle. Action is supplied by the
// screen layer so this package stays independent of app-specific commands.
type Target struct {
	Action string
	Value  string
	Index  int
	X      int
	Y      int
	Width  int
	Height int
}

// Targets keeps regions in paint order. Hit walks backwards so panels added
// after the transcript win over the transcript rows they cover.
type Targets struct {
	items []Target
}

func (t *Targets) Add(target Target) {
	if target.Width <= 0 || target.Height <= 0 {
		return
	}
	t.items = append(t.items, target)
}

func (t Targets) Hit(x, y int) (Target, bool) {
	for index := len(t.items) - 1; index >= 0; index-- {
		target := t.items[index]
		if x >= target.X && x < target.X+target.Width &&
			y >= target.Y && y < target.Y+target.Height {
			return target, true
		}
	}
	return Target{}, false
}

// MousePoint maps a raw mouse event to a clamped cell inside the screen so a
// drag that leaves the terminal still has a valid selection endpoint.
func MousePoint(msg tea.MouseMsg, width, height int) Point {
	point := Point{X: msg.X, Y: msg.Y}
	if width > 0 {
		point.X = min(max(point.X, 0), width-1)
	} else {
		point.X = 0
	}
	if height > 0 {
		point.Y = min(max(point.Y, 0), height-1)
	} else {
		point.Y = 0
	}
	return point
}
