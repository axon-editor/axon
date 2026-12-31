// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package app

import (
	"strings"
	"time"

	appusage "github.com/GordenArcher/axon-core/internal/agentcli/tui/app/usage"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/clipboard"
	questionview "github.com/GordenArcher/axon-core/internal/agentcli/tui/components/question"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/interaction"
	tea "github.com/charmbracelet/bubbletea"
)

const (
	actionBlocked         = ""
	actionSlash           = "slash"
	actionModel           = "model"
	actionSession         = "session"
	actionThoughtPicker   = "thought-picker"
	actionUsageClose      = "usage-close"
	actionApprovalAllow   = "approval-allow"
	actionApprovalSession = "approval-session"
	actionApprovalDeny    = "approval-deny"
	actionQuestionOption  = "question-option"
	actionQuestionSubmit  = "question-submit"
	actionQuestionSkip    = "question-skip"
	actionTool            = "tool"
	actionThought         = "thought"
	actionCode            = "code"
	transcriptTopRow      = 1
	modalChromeRows       = 4
	copyStatus            = "Copied"
	copyFailedStatus      = "Copy failed"
	copyNoticeDuration    = 1500 * time.Millisecond
)

type clipboardCopiedMsg struct {
	seq uint64
	err error
}

type copyNoticeExpiredMsg struct {
	seq uint64
}

func (m Model) handleMouse(msg tea.MouseMsg) (tea.Model, tea.Cmd) {
	if msg.Button == tea.MouseButtonWheelUp {
		m.viewport.ScrollUp(m.viewport.MouseWheelDelta)
		return m, nil
	}
	if msg.Button == tea.MouseButtonWheelDown {
		m.viewport.ScrollDown(m.viewport.MouseWheelDelta)
		return m, nil
	}

	switch msg.Action {
	case tea.MouseActionPress:
		if msg.Button != tea.MouseButtonLeft {
			return m, nil
		}
		m.selection.Begin(interaction.MousePoint(msg, m.width, m.height))
		return m, nil
	case tea.MouseActionMotion:
		if m.selection.Active {
			m.selection.Extend(interaction.MousePoint(msg, m.width, m.height))
		}
		return m, nil
	case tea.MouseActionRelease:
		if !m.selection.Active {
			return m, nil
		}
		point := m.selection.Focus
		if m.selection.Dragging() {
			text := m.selection.Extract(m.View())
			m.selection.Clear()
			if strings.TrimSpace(text) == "" {
				return m, nil
			}
			if m.status != copyStatus && m.status != copyFailedStatus {
				m.copyRestoreStatus = m.status
			}
			m.copyNoticeSeq++
			seq := m.copyNoticeSeq
			m.status = copyStatus
			return m, tea.Batch(
				copyToClipboard(text, seq),
				expireCopyNotice(seq),
			)
		}
		m.selection.Clear()
		return m.handleClick(point.X, point.Y)
	default:
		return m, nil
	}
}

func copyToClipboard(text string, seq uint64) tea.Cmd {
	return func() tea.Msg {
		return clipboardCopiedMsg{seq: seq, err: clipboard.Write(text)}
	}
}

func expireCopyNotice(seq uint64) tea.Cmd {
	return tea.Tick(copyNoticeDuration, func(time.Time) tea.Msg {
		return copyNoticeExpiredMsg{seq: seq}
	})
}

func (m Model) handleClick(x, y int) (tea.Model, tea.Cmd) {
	target, ok := m.clickTargets().Hit(x, y)
	if !ok {
		return m, nil
	}
	switch target.Action {
	case actionSlash:
		return m.runSlashCommand(target.Value)
	case actionModel:
		if !m.picker.SelectID(target.Value) {
			return m, nil
		}
		return m.chooseModel(target.Value)
	case actionSession:
		if m.sessionPicker.SelectID(target.Value) {
			m.sessionPickerOpen = false
			m.loadSession(target.Value)
		}
		return m, nil
	case actionThoughtPicker:
		if m.conversation.ToggleThoughtAt(target.Index) {
			m.conversation.ThoughtOpen = false
			m.status = "Ready"
			m.layout()
			m.scrollToMessage(target.Index)
		}
		return m, nil
	case actionUsageClose:
		m.usageOpen = false
		m.status = "Ready"
		m.layout()
		return m, nil
	case actionApprovalAllow:
		return m.resolveApproval(true, false)
	case actionApprovalSession:
		return m.resolveApproval(true, true)
	case actionApprovalDeny:
		return m.resolveApproval(false, false)
	case actionQuestionOption:
		m.selectQuestionOption(target.Index)
		return m, nil
	case actionQuestionSubmit:
		m.submitQuestion()
		return m, nil
	case actionQuestionSkip:
		m.finishQuestion(true)
		return m, nil
	case actionTool:
		if m.conversation.ToggleTool(target.Value) {
			m.layout()
		}
		return m, nil
	case actionThought:
		if m.conversation.ToggleThought(target.Value) {
			m.layout()
		}
		return m, nil
	case actionCode:
		if m.conversation.ToggleCodeBlock(target.Value, target.Index) {
			m.layout()
		}
		return m, nil
	default:
		return m, nil
	}
}

func (m Model) clickTargets() interaction.Targets {
	var targets interaction.Targets
	if m.conversation.ThoughtOpen {
		for _, row := range m.conversation.ThoughtPicker.ClickRows(m.height) {
			targets.Add(interaction.Target{
				Action: actionThoughtPicker,
				Index:  row.Index,
				X:      0,
				Y:      row.Row,
				Width:  m.width,
				Height: 1,
			})
		}
		return targets
	}
	if m.sessionPickerOpen {
		for _, row := range m.sessionPicker.ClickRows(m.height) {
			targets.Add(interaction.Target{
				Action: actionSession,
				Value:  row.ID,
				X:      0,
				Y:      row.Row,
				Width:  m.width,
				Height: 1,
			})
		}
		return targets
	}

	m.addTranscriptTargets(&targets)
	if m.approvalOpen || m.questionOpen {
		m.addModalTargets(&targets)
	}
	if m.composer.Open {
		m.addSlashTargets(&targets)
	} else if m.pickerOpen {
		m.addModelTargets(&targets)
	} else if m.usageOpen {
		m.addUsageTargets(&targets)
	}
	return targets
}

func (m Model) addTranscriptTargets(targets *interaction.Targets) {
	if m.renderer == nil || m.viewport.Height <= 0 {
		return
	}
	for _, hit := range m.renderer.Hits() {
		start := hit.Start - m.viewport.YOffset
		end := hit.End - m.viewport.YOffset
		if end <= 0 || start >= m.viewport.Height {
			continue
		}
		start = max(0, start)
		end = min(m.viewport.Height, end)
		action := ""
		switch hit.Kind {
		case transcript.HitTool:
			action = actionTool
		case transcript.HitThought:
			action = actionThought
		case transcript.HitCode:
			action = actionCode
		default:
			continue
		}
		targets.Add(interaction.Target{
			Action: action,
			Value:  hit.MessageID,
			Index:  hit.Block,
			X:      0,
			Y:      transcriptTopRow + start,
			Width:  m.width,
			Height: end - start,
		})
	}
}

func (m Model) addSlashTargets(targets *interaction.Targets) {
	lineCount := m.composer.Menu.Height()
	top, hidden := m.floatingPanelPlacement(lineCount)
	m.addPanelBlocker(targets, top, lineCount-hidden)
	for _, row := range m.composer.Menu.ClickRows() {
		if row.Row < hidden {
			continue
		}
		y := top + row.Row - hidden
		if y < 0 || y >= m.height {
			continue
		}
		targets.Add(interaction.Target{
			Action: actionSlash,
			Value:  row.Name,
			X:      0,
			Y:      y,
			Width:  m.width,
			Height: 1,
		})
	}
}

func (m Model) addModelTargets(targets *interaction.Targets) {
	lineCount := m.picker.PanelHeight()
	top, hidden := m.floatingPanelPlacement(lineCount)
	m.addPanelBlocker(targets, top, lineCount-hidden)
	for _, row := range m.picker.ClickRows() {
		if row.Row < hidden {
			continue
		}
		y := top + row.Row - hidden
		if y < 0 || y >= m.height {
			continue
		}
		targets.Add(interaction.Target{
			Action: actionModel,
			Value:  row.ID,
			X:      0,
			Y:      y,
			Width:  m.width,
			Height: 1,
		})
	}
}

func (m Model) addUsageTargets(targets *interaction.Targets) {
	panel := m.activePanel()
	if panel == "" {
		return
	}
	lineCount := strings.Count(strings.TrimRight(panel, "\n"), "\n") + 1
	top, hidden := m.floatingPanelPlacement(lineCount)
	m.addPanelBlocker(targets, top, lineCount-hidden)
	row := appusage.CloseRow(m.usage)
	if row < hidden {
		return
	}
	y := top + row - hidden
	if y < 0 || y >= m.height {
		return
	}
	targets.Add(interaction.Target{
		Action: actionUsageClose,
		X:      0,
		Y:      y,
		Width:  m.width,
		Height: 1,
	})
}

func (m Model) addPanelBlocker(targets *interaction.Targets, top, height int) {
	if height <= 0 || top >= m.height {
		return
	}
	targets.Add(interaction.Target{
		Action: actionBlocked,
		X:      0,
		Y:      top,
		Width:  m.width,
		Height: min(height, m.height-top),
	})
}

func (m Model) addModalTargets(targets *interaction.Targets) {
	if m.modalHeight <= 0 {
		return
	}
	modalTop := modalChromeRows + m.viewport.Height
	if m.approvalOpen {
		for _, action := range m.approval.HitActions(m.modalHeight) {
			if action.Row < 0 || action.Row >= m.modalHeight {
				continue
			}
			name := ""
			switch action.Kind {
			case "allow":
				name = actionApprovalAllow
			case "session":
				name = actionApprovalSession
			case "deny":
				name = actionApprovalDeny
			}
			if name == "" {
				continue
			}
			targets.Add(interaction.Target{
				Action: name,
				X:      action.X,
				Y:      modalTop + action.Row,
				Width:  action.Width,
				Height: 1,
			})
		}
	}
	if m.questionOpen {
		actions := questionview.HitActions(
			m.question,
			m.questionIndex,
			m.questionSelection,
			m.questionSelections[m.questionIndex],
			m.questionInput,
			m.width,
			m.modalHeight,
		)
		for _, action := range actions {
			if action.Row < 0 || action.Row >= m.modalHeight {
				continue
			}
			name := ""
			switch action.Kind {
			case "option":
				name = actionQuestionOption
			case "submit":
				name = actionQuestionSubmit
			case "skip":
				name = actionQuestionSkip
			}
			if name == "" {
				continue
			}
			targets.Add(interaction.Target{
				Action: name,
				Index:  action.Option,
				X:      action.X,
				Y:      modalTop + action.Row,
				Width:  action.Width,
				Height: 1,
			})
		}
	}
}
