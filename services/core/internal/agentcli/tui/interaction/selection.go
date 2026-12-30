// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package interaction

import (
	"strings"

	"github.com/charmbracelet/x/ansi"
)

const (
	selectionOn  = "\x1b[7m"
	selectionOff = "\x1b[27m"
)

// Point is one terminal cell. X and Y are zero-based screen coordinates so
// mouse events and rendered view lines share the same coordinate space.
type Point struct {
	X int
	Y int
}

// Selection tracks a drag inside the rendered frame. The terminal still
// reports mouse motion because the TUI needs clicks and wheel scrolling, so
// selecting and highlighting text has to be owned here instead of by the
// terminal.
type Selection struct {
	Anchor Point
	Focus  Point
	Active bool
}

func (s *Selection) Begin(point Point) {
	s.Anchor = point
	s.Focus = point
	s.Active = true
}

func (s *Selection) Extend(point Point) {
	if !s.Active {
		return
	}
	s.Focus = point
}

func (s *Selection) Clear() {
	*s = Selection{}
}

func (s Selection) Dragging() bool {
	return s.Active && s.Anchor != s.Focus
}

func (s Selection) ordered() (Point, Point, bool) {
	if !s.Dragging() {
		return Point{}, Point{}, false
	}
	start, end := s.Anchor, s.Focus
	if start.Y > end.Y || (start.Y == end.Y && start.X > end.X) {
		start, end = end, start
	}
	return start, end, true
}

func rowBounds(start, end Point, row int) (int, int) {
	left := 0
	if row == start.Y {
		left = start.X
	}
	right := int(^uint(0) >> 1)
	if row == end.Y {
		right = end.X + 1
	}
	if left < 0 {
		left = 0
	}
	if right <= left {
		return 0, 0
	}
	return left, right
}

// Highlight applies reverse video to the selected cells after the screen has
// been composed. Reapplying it per grapheme survives the renderer's frequent
// style resets and keeps the rest of the line's colours intact.
func (s Selection) Highlight(view string) string {
	start, end, ok := s.ordered()
	if !ok {
		return view
	}
	lines := strings.Split(view, "\n")
	for row := start.Y; row <= end.Y && row < len(lines); row++ {
		if row < 0 {
			continue
		}
		left, right := rowBounds(start, end, row)
		if right <= left {
			continue
		}
		lines[row] = highlightLine(lines[row], left, right)
	}
	return strings.Join(lines, "\n")
}

// Extract returns the selected visible text. Trailing padding is removed per
// line so full-row drags do not copy the panel's blank cells, while leading
// indentation inside a selected row is preserved.
func (s Selection) Extract(view string) string {
	start, end, ok := s.ordered()
	if !ok {
		return ""
	}
	lines := strings.Split(view, "\n")
	selected := make([]string, 0, end.Y-start.Y+1)
	for row := start.Y; row <= end.Y && row < len(lines); row++ {
		if row < 0 {
			continue
		}
		left, right := rowBounds(start, end, row)
		selected = append(selected, strings.TrimRight(extractLine(lines[row], left, right), " "))
	}
	return strings.Trim(strings.Join(selected, "\n"), "\n")
}

func highlightLine(raw string, left, right int) string {
	var builder strings.Builder
	builder.Grow(len(raw) + 16)
	column := 0
	state := byte(0)
	for len(raw) > 0 {
		sequence, width, read, nextState := ansi.DecodeSequence(raw, state, nil)
		if read <= 0 {
			break
		}
		state = nextState
		if width > 0 {
			if column < right && column+width > left {
				builder.WriteString(selectionOn)
				builder.WriteString(sequence)
				builder.WriteString(selectionOff)
			} else {
				builder.WriteString(sequence)
			}
			column += width
		} else {
			builder.WriteString(sequence)
		}
		raw = raw[read:]
	}
	return builder.String()
}

func extractLine(raw string, left, right int) string {
	var builder strings.Builder
	column := 0
	state := byte(0)
	for len(raw) > 0 {
		sequence, width, read, nextState := ansi.DecodeSequence(raw, state, nil)
		if read <= 0 {
			break
		}
		state = nextState
		if width > 0 {
			if column < right && column+width > left {
				builder.WriteString(sequence)
			}
			column += width
		}
		raw = raw[read:]
	}
	return builder.String()
}
