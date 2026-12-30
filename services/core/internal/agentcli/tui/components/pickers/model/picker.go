// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package model

import (
	"fmt"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/fuzzy"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/GordenArcher/axon-core/internal/ai"
	"github.com/charmbracelet/lipgloss"
)

// Picker renders the grouped model catalog. The selected index points into the
// row slice, headers included, so scrolling stays aligned with what is drawn;
// navigation skips the headers explicitly.
type Picker struct {
	models    []ai.ModelInfo
	query     string
	rows      []Row
	selected  int
	currentID string
	offset    int
}

// New selects the current model when it is present. If the requested model
// disappeared from the catalog, the first selectable row becomes the anchor so
// Enter cannot land on a heading.
func New(models []ai.ModelInfo, currentID string) Picker {
	picker := Picker{models: models, currentID: currentID}
	picker.refilter()
	for index, row := range picker.rows {
		if !row.Header && row.Model.ID == currentID {
			picker.selected = index
			break
		}
	}
	return picker
}

func (m *Picker) refilter() {
	m.rows = groupedRows(filterCatalog(m.models, m.query))
	m.selected = firstModelRow(m.rows)
	m.offset = 0
}

func filterCatalog(models []ai.ModelInfo, query string) []ai.ModelInfo {
	query = strings.TrimSpace(query)
	if query == "" {
		return models
	}
	// Matching label, id, and provider mirrors the /models argument filter so
	// typing a provider or model abbreviation narrows the same way.
	return fuzzy.FilterFields(models, query, func(model ai.ModelInfo) []string {
		return []string{model.Label, model.ID, model.ProviderLabel}
	})
}

func (m Picker) Query() string {
	return m.query
}

func (m *Picker) AppendQuery(value string) {
	if value == "" {
		return
	}
	m.query += value
	m.refilter()
}

func (m *Picker) Backspace() {
	if m.query == "" {
		return
	}
	runes := []rune(m.query)
	m.query = string(runes[:len(runes)-1])
	m.refilter()
}

func (m *Picker) ClearQuery() {
	if m.query == "" {
		return
	}
	m.query = ""
	m.refilter()
}

func (m *Picker) SetQuery(query string) {
	query = strings.TrimSpace(query)
	if query == m.query {
		return
	}
	m.query = query
	m.refilter()
}

// firstModelRow exists because rows can start with a provider heading. A zero
// index would otherwise make Enter select that heading and return an empty id.
func firstModelRow(rows []Row) int {
	for index, row := range rows {
		if !row.Header {
			return index
		}
	}
	return 0
}

// Move walks by selectable rows, not by slice index. Stepping through headers
// would leave the highlight on a line that cannot be chosen and make the picker
// feel stuck on every group boundary.
func (m *Picker) Move(delta int) {
	if len(m.rows) == 0 {
		return
	}
	direction := 1
	steps := delta
	if steps < 0 {
		direction = -1
		steps = -steps
	}
	for step := 0; step < steps; step++ {
		next := m.selected
		for attempt := 0; attempt < len(m.rows); attempt++ {
			next = (next + direction + len(m.rows)) % len(m.rows)
			if !m.rows[next].Header {
				break
			}
		}
		if m.rows[next].Header {
			return
		}
		m.selected = next
	}
}

// SelectedID returns empty when the index somehow lands on a heading. The
// caller treats that as "nothing selected" instead of switching to a blank id.
func (m Picker) SelectedID() string {
	if len(m.rows) == 0 || m.selected >= len(m.rows) {
		return ""
	}
	row := m.rows[m.selected]
	if row.Header {
		return ""
	}
	return row.Model.ID
}

// SelectedAvailable keeps uninstalled Axon models visible but unselectable.
// OpenCode marks its entries available up front, so the same check covers both
// backends without a special case in the key handler.
func (m Picker) SelectedAvailable() bool {
	if len(m.rows) == 0 || m.selected >= len(m.rows) {
		return false
	}
	row := m.rows[m.selected]
	return !row.Header && row.Model.Available
}

const (
	pickerVisibleRows       = 7
	pickerPanelHeight       = pickerVisibleRows + 6
	pickerHorizontalPadding = 2
	pickerBodyStartRow      = 4
)

// ClickRow is one selectable model row relative to the rendered picker.
type ClickRow struct {
	Row int
	ID  string
}

func (m Picker) PanelHeight() int {
	return pickerPanelHeight
}

func (m Picker) visibleOffset() int {
	offset := m.offset
	if m.selected < offset {
		offset = m.selected
	}
	if m.selected >= offset+pickerVisibleRows {
		offset = m.selected - pickerVisibleRows + 1
	}
	return offset
}

func (m Picker) ClickRows() []ClickRow {
	offset := m.visibleOffset()
	rows := make([]ClickRow, 0, pickerVisibleRows)
	for line := 0; line < pickerVisibleRows && offset+line < len(m.rows); line++ {
		row := m.rows[offset+line]
		if row.Header {
			continue
		}
		rows = append(rows, ClickRow{
			Row: pickerBodyStartRow + line,
			ID:  row.Model.ID,
		})
	}
	return rows
}

// SelectID moves the highlight to a clicked model. Enter then follows the same
// availability check as keyboard selection.
func (m *Picker) SelectID(id string) bool {
	for index, row := range m.rows {
		if row.Header || row.Model.ID != id {
			continue
		}
		m.selected = index
		return true
	}
	return false
}

// View renders the filterable catalog as a compact ash panel above the
// composer. Keeping the height fixed prevents the empty transcript wordmark
// from shifting as the filter narrows the row count.
func (m Picker) View(width, _ int) string {
	width = max(1, width)
	innerWidth := max(1, width-pickerHorizontalPadding*2)
	blank := theme.PanelSurface.Render(strings.Repeat(" ", width))

	offset := m.visibleOffset()

	rows := make([]string, 0, pickerPanelHeight)
	rows = append(rows, blank, blank)
	rows = append(rows, panelLine(theme.PanelTitle.Render("Models"), len("Models"), width))
	rows = append(rows, m.renderSearch(innerWidth, width))

	bodyRows := 0
	if len(m.rows) == 0 {
		message := "No models reported by the runtime."
		if strings.TrimSpace(m.query) != "" {
			message = fmt.Sprintf("No models match %q.", m.query)
		}
		bodyRows++
		rows = append(rows, panelTextRow(theme.PanelHint, message, innerWidth, width))
	} else {
		for index := offset; index < len(m.rows) && index < offset+pickerVisibleRows; index++ {
			rows = append(rows, m.renderRow(m.rows[index], index == m.selected, innerWidth, width))
			bodyRows++
		}
	}
	for bodyRows < pickerVisibleRows {
		rows = append(rows, blank)
		bodyRows++
	}

	hint := "type to filter · ↑↓ move · enter select · esc close"
	if m.query != "" {
		hint = "↑↓ move · enter select · esc clear filter"
	}
	hint = truncate(hint, innerWidth)
	rows = append(rows, panelLine(theme.PanelHint.Render(hint), lipgloss.Width(hint), width))
	rows = append(rows, blank)
	return strings.Join(rows, "\n")
}

func (m Picker) renderRow(row Row, selected bool, innerWidth, width int) string {
	if row.Header {
		return panelTextRow(theme.PanelHint, " "+row.Label, innerWidth, width)
	}

	suffix := ""
	if !row.Model.Available {
		suffix += "  not installed"
	}
	if row.Model.ID == m.currentID {
		suffix += "  current"
	}

	if selected {
		gutter := strings.Repeat(" ", pickerHorizontalPadding)
		content := row.Label + "  " + row.Model.ID + suffix
		content = padRight(truncate(content, max(1, innerWidth-2)), max(1, innerWidth-2))
		return theme.PanelSelected.Render(gutter) +
			theme.PanelSelectedAccent.Render("▌") +
			theme.PanelSelected.Render(" "+content) +
			theme.PanelSelected.Render(gutter)
	}
	content := "  " + row.Label + "  " + row.Model.ID + suffix
	return panelTextRow(theme.PanelText, content, innerWidth, width)
}

func (m Picker) renderSearch(innerWidth, width int) string {
	gutter := strings.Repeat(" ", pickerHorizontalPadding)
	if m.query == "" {
		return panelTextRow(theme.PanelHint, "Filter  type to filter…", innerWidth, width)
	}
	label := "Filter  "
	query := truncate(m.query, max(1, innerWidth-lipgloss.Width(label)))
	fill := max(0, innerWidth-lipgloss.Width(label)-lipgloss.Width(query))
	return theme.PanelSurface.Render(gutter) +
		theme.PanelHint.Render(label) +
		theme.PanelAccent.Render(query) +
		theme.PanelSurface.Render(strings.Repeat(" ", fill)+gutter)
}

func panelTextRow(style lipgloss.Style, value string, innerWidth, width int) string {
	gutter := strings.Repeat(" ", pickerHorizontalPadding)
	padded := padRight(truncate(value, innerWidth), innerWidth)
	return theme.PanelSurface.Render(gutter) +
		style.Render(padded) +
		theme.PanelSurface.Render(gutter)
}

func panelLine(content string, contentWidth, width int) string {
	gutter := strings.Repeat(" ", pickerHorizontalPadding)
	fill := max(0, width-pickerHorizontalPadding*2-contentWidth)
	return theme.PanelSurface.Render(gutter) +
		content +
		theme.PanelSurface.Render(strings.Repeat(" ", fill)+gutter)
}

func padRight(value string, width int) string {
	return value + strings.Repeat(" ", max(0, width-lipgloss.Width(value)))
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
