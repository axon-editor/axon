// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package app

import (
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/app/brand"
	appusage "github.com/GordenArcher/axon-core/internal/agentcli/tui/app/usage"
	questionview "github.com/GordenArcher/axon-core/internal/agentcli/tui/components/question"
	transcriptview "github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/charmbracelet/lipgloss"
)

// layout recalculates the transcript height after a resize, a composer growth,
// or a slash menu height change. It is the only place that writes viewport and
// composer dimensions so those three triggers cannot drift apart.
func (m *Model) layout() {
	if m.width <= 0 || m.height <= 0 {
		return
	}

	composerHeight := m.composer.Height() + 2
	// Header, blank line, status, blank line, composer, hints, and path.
	// Slash, usage, and model panels float over the transcript bottom so their
	// height changes cannot move the wordmark, status line, or composer.
	viewportHeight := m.height - 1 - 3 - composerHeight - 1 - 1
	if m.approvalOpen || m.questionOpen {
		viewportHeight -= 9
	}
	if viewportHeight < 3 {
		viewportHeight = 3
	}
	m.viewportBaseHeight = viewportHeight

	m.viewport.Width = max(20, m.width)
	m.viewport.Height = viewportHeight
	m.composer.Input.SetWidth(max(20, m.width-4))
	m.ensureRenderer()
	m.renderer.SetWidth(m.viewport.Width)
	m.updateTranscript()
}

// updateTranscript re-renders the conversation and preserves the user's scroll
// position unless they were already at the bottom. Auto-scrolling every frame
// would fight someone reading earlier tool output while a thought streams.
func (m *Model) updateTranscript() {
	m.ensureRenderer()
	thoughtID, toolID := "", ""
	if m.conversation.Streaming && len(m.conversation.Messages) > 0 {
		last := m.conversation.Messages[len(m.conversation.Messages)-1]
		if last.Thinking && !last.Collapsed {
			thoughtID = last.ID
		}
		if last.Tool != nil && last.Tool.Running {
			toolID = last.Tool.CallID
		}
	}
	m.renderer.SetActivity(m.spinner.View(), thoughtID, toolID)

	wasAtBottom := m.viewport.AtBottom()
	if len(m.conversation.Messages) == 0 {
		anchor := m.viewport.Height
		if m.viewportBaseHeight > 0 {
			anchor = m.viewportBaseHeight
		}
		m.viewport.SetContent(brand.RenderAnchored(
			m.viewport.Width,
			m.viewport.Height,
			anchor,
		))
	} else {
		m.viewport.SetContent(m.renderer.Render(
			m.conversation.Messages,
			m.conversation.ActiveMessage(),
		))
	}
	if wasAtBottom {
		m.viewport.GotoBottom()
	}
}

// ensureRenderer keeps tests and any future lightweight model construction from
// panicking before NewModel has run. The renderer has no state worth delaying.
func (m *Model) ensureRenderer() {
	if m.renderer == nil {
		m.renderer = transcriptview.New()
		m.renderer.SetWidth(m.viewport.Width)
	}
}

// View composes the screen from transcript, status, and composer. Overlays
// replace the whole frame instead of drawing above it, which keeps a picker
// from leaking the previous composer underneath.
func (m Model) View() string {
	if m.width <= 0 || m.height <= 0 {
		return theme.Subtle.Render("Loading Axon...")
	}
	if overlay, ok := m.overlayView(); ok {
		return overlay
	}

	parts := []string{
		m.renderHeader(),
		m.viewport.View(),
		"",
		m.renderStatusLine(),
		"",
	}
	if m.approvalOpen {
		parts = append(parts, m.approval.View(m.width, 9))
	}
	if m.questionOpen {
		parts = append(parts, questionview.View(m.question, m.questionIndex, m.questionSelection, m.questionSelections[m.questionIndex], m.questionInput, m.width, 9))
	}
	parts = append(parts,
		m.renderComposer(),
		m.renderComposerHints(),
		theme.Subtle.Render(truncatePath(m.workspace, max(8, m.width))),
	)

	base := lipgloss.JoinVertical(lipgloss.Left, parts...)
	return m.overlayActivePanel(base)
}

func (m Model) activePanel() string {
	switch {
	case m.composer.Open:
		return m.composer.Menu.View(m.width)
	case m.pickerOpen:
		return m.picker.View(m.width, m.picker.PanelHeight())
	case m.usageOpen:
		return appusage.Panel(m.usage, m.width)
	default:
		return ""
	}
}

// overlayActivePanel paints the open slash, model, or usage panel over the
// bottom rows of the transcript. Status, composer, and the transcript height
// remain untouched, so panels do not push existing content upward.
func (m Model) overlayActivePanel(base string) string {
	panel := m.activePanel()
	if panel == "" {
		return base
	}
	panelLines := strings.Split(strings.TrimRight(panel, "\n"), "\n")
	baseLines := strings.Split(base, "\n")
	composerHeight := m.composer.Height() + 2
	composerTop := len(baseLines) - composerHeight - 2
	// Keep the blank/status/blank rows above the composer visible; only the
	// transcript region accepts the floating panel.
	top := composerTop - 3 - len(panelLines)
	if top < 0 {
		panelLines = panelLines[-top:]
		top = 0
	}
	for index, line := range panelLines {
		if top+index >= len(baseLines) {
			break
		}
		baseLines[top+index] = line
	}
	return strings.Join(baseLines, "\n")
}

// overlayView owns the whole screen for transcript and session pickers only.
// The model picker and usage report render as panels above the composer so the
// transcript and empty wordmark stay visible.
func (m Model) overlayView() (string, bool) {
	switch {
	case m.conversation.ThoughtOpen:
		return m.conversation.ThoughtPicker.View(m.width, m.height), true
	case m.sessionPickerOpen:
		return m.sessionPicker.View(m.width, m.height), true
	default:
		return "", false
	}
}

// renderHeader keeps the model visible on the right while the product mark
// anchors the left. The model id is truncated first because the mark is the
// stable orientation cue.
func (m Model) renderHeader() string {
	left := theme.Header.Render("axon")
	right := theme.Subtle.Render(truncateLabel(m.modelID, max(8, m.width/3)))
	gap := m.width - lipgloss.Width(left) - lipgloss.Width(right)
	if gap < 1 {
		return left
	}
	return left + strings.Repeat(" ", gap) + right
}

// renderStatusLine hides the generic loader once a thought or tool owns the
// activity marker. A second spinner below the transcript made the screen look
// like two different agents were running.
func (m Model) renderStatusLine() string {
	if m.selectMode {
		return theme.ToolActive.Render(
			"· Selection mode · drag to copy · Ctrl+Y to return",
		)
	}

	left := ""
	switch {
	// Once answer text is streaming, the answer itself is the activity. Keeping
	// a second "Working" line below it makes the screen noisy, so drop it.
	case m.conversation.Streaming &&
		(m.conversation.Responding || m.conversation.HasContextualActivity()):
	case m.conversation.Streaming:
		left = m.spinner.View() + " " + theme.StatusActive.Render("Working...")
	default:
		status := m.status
		if status == "" {
			status = "Ready"
		}
		status = truncateLabel(status, max(8, m.width-2))
		style := theme.Status
		if status == "Error" {
			style = theme.Error
		}
		left = style.Render("·") + " " + style.Render(status)
	}

	return m.alignStatus(left, appusage.Label(m.usage))
}

// alignStatus pins usage to the right edge so token counts do not move when the
// status text changes length. When the terminal is too narrow the usage chip is
// dropped instead of truncating the status the user is waiting on.
func (m Model) alignStatus(left, usage string) string {
	if usage == "" {
		return left
	}
	right := theme.Subtle.Render(usage)
	leftWidth := lipgloss.Width(left)
	rightWidth := lipgloss.Width(right)
	// Drop the chip before letting it squeeze the status text. A truncated
	// "Compacting context..." hides the very state the user needs to see.
	if leftWidth+rightWidth+1 > m.width {
		if left != "" {
			return left
		}
		return theme.Subtle.Render(truncateLabel(usage, max(8, m.width)))
	}
	padding := m.width - leftWidth - rightWidth
	return left + strings.Repeat(" ", max(0, padding)) + right
}

func (m Model) renderComposer() string {
	width := max(20, m.width)
	innerWidth := max(16, width-4)
	border := theme.CircuitBorder

	top := border.Render(
		"╭" + strings.Repeat("─", max(1, width-2)) + "╮",
	)
	lines := strings.Split(m.composer.Input.View(), "\n")
	height := m.composer.Height()
	rows := make([]string, 0, height)
	for index := 0; index < height; index++ {
		line := ""
		if index < len(lines) {
			line = paintPanelBackground(lines[index])
		}
		padding := innerWidth - lipgloss.Width(line)
		if padding < 0 {
			padding = 0
		}
		rows = append(rows, border.Render("│")+
			theme.PanelSurface.Render(" ")+
			line+
			theme.PanelSurface.Render(strings.Repeat(" ", padding)+" ")+
			border.Render("│"))
	}
	bottom := border.Render(
		"╰" + strings.Repeat("─", max(1, width-2)) + "╯",
	)
	return strings.Join(
		append(append([]string{top}, rows...), bottom),
		"\n",
	)
}

// paintPanelBackground reapplies the panel's background after every ANSI reset
// inside the textarea view. The textarea styles each prompt, cursor, and text
// segment independently, and those resets would otherwise expose the terminal
// background across the rest of the input row.
func paintPanelBackground(line string) string {
	const ansiReset = "\x1b[0m"
	sample := theme.PanelSurface.Render("x")
	index := strings.IndexByte(sample, 'x')
	if index <= 0 {
		return line
	}
	background := sample[:index]
	line = strings.ReplaceAll(line, ansiReset, ansiReset+background)
	line = strings.ReplaceAll(line, "\x1b[m", "\x1b[m"+background)
	return background + line + ansiReset
}

func (m Model) renderComposerHints() string {
	hints := "enter send · ⇧↵ newline · esc cancel · ⌃T thoughts · ⌃O output · ⌃Y select"
	if m.width < 110 {
		hints = "enter send · esc cancel · ⌃C quit"
	}
	hints = truncateLabel(hints, max(8, m.width))
	if padding := m.width - lipgloss.Width(hints); padding > 0 {
		hints = strings.Repeat(" ", padding) + hints
	}
	return theme.Subtle.Render(hints)
}

func truncateLabel(value string, width int) string {
	if width <= 0 {
		return ""
	}
	runes := []rune(value)
	if len(runes) <= width {
		return value
	}
	if width <= 1 {
		return string(runes[:width])
	}
	return string(runes[:width-1]) + "…"
}

// truncatePath keeps the tail of a path because the last folder is the useful
// part when the terminal is narrower than the workspace path.
func truncatePath(value string, width int) string {
	if width <= 0 {
		return ""
	}
	runes := []rune(value)
	if len(runes) <= width {
		return value
	}
	if width <= 1 {
		return "…"
	}
	return "…" + string(runes[len(runes)-(width-1):])
}
