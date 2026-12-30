// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package app

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/GordenArcher/axon-core/internal/agentcli/configstore"
	appcatalog "github.com/GordenArcher/axon-core/internal/agentcli/tui/app/catalog"
	apptranscript "github.com/GordenArcher/axon-core/internal/agentcli/tui/app/transcript"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client/agent"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components"
	modelpicker "github.com/GordenArcher/axon-core/internal/agentcli/tui/components/pickers/model"
	sessionpicker "github.com/GordenArcher/axon-core/internal/agentcli/tui/components/pickers/session"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/fuzzy"
	"github.com/GordenArcher/axon-core/internal/ai"
	store "github.com/GordenArcher/axon-core/internal/sessions"
	"github.com/charmbracelet/bubbles/spinner"
	tea "github.com/charmbracelet/bubbletea"
)

const (
	eventBuffer    = 64
	decisionBuffer = 1
)

// Update is the top-level event router. Overlays get first refusal on keys so
// typing in the textarea cannot leak into an open picker.
func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		m.layout()
		return m, nil

	case tea.KeyMsg:
		if msg.String() == "ctrl+c" {
			if m.cancel != nil {
				m.cancel()
			}
			return m, tea.Quit
		}
		if m.questionOpen {
			return m.updateQuestion(msg)
		}
		if m.approvalOpen {
			return m.updateApproval(msg)
		}
		if m.conversation.ThoughtOpen {
			return m.updateThoughtPicker(msg)
		}
		if m.sessionPickerOpen {
			return m.updateSessionPicker(msg)
		}
		if m.pickerOpen {
			return m.updatePicker(msg)
		}
		if m.usageOpen {
			m.usageOpen = false
			if msg.String() == "esc" {
				m.status = "Ready"
				m.layout()
				return m, nil
			}
			m.layout()
		}
		if m.composer.Open {
			switch msg.String() {
			case "up":
				m.composer.MoveMenu(-1)
				return m, nil
			case "down":
				m.composer.MoveMenu(1)
				return m, nil
			case "tab":
				if command, ok := m.composer.SelectedCommand(); ok {
					if m.composer.SetValue("/" + command.Name) {
						m.layout()
					}
				}
				return m, nil
			case "esc":
				m.closeSlashMenu()
				return m, nil
			case "enter":
				return m.runSlashSelection()
			}
		}

		// Single-line drafts use Up/Down for history; multiline drafts keep the
		// textarea's normal cursor movement so editing earlier lines still works.
		if !m.composer.Open && !strings.Contains(m.composer.Value(), "\n") {
			switch msg.String() {
			case "up":
				m.composer.MoveHistory(-1)
				return m, nil
			case "down":
				m.composer.MoveHistory(1)
				return m, nil
			}
		}

		switch msg.String() {
		case "esc":
			if m.conversation.Streaming && m.cancel != nil {
				m.cancel()
				m.status = "Cancelling..."
			} else {
				m.composer.Reset()
			}
			return m, nil
		case "enter":
			if m.conversation.Streaming {
				return m, nil
			}
			return m.sendPrompt(m.composer.Value())
		case "pgup":
			m.viewport.ViewUp()
			return m, nil
		case "pgdown":
			m.viewport.ViewDown()
			return m, nil
		case "ctrl+t":
			if !m.conversation.OpenThoughtPicker() {
				m.status = "No thoughts in this conversation"
				return m, nil
			}
			m.status = "Thoughts"
			return m, nil
		case "ctrl+o":
			m.conversation.ToggleToolOutput()
			m.updateTranscript()
			return m, nil
		case "ctrl+y":
			// Enter a terminal-native selection mode so the user can drag and
			// copy. Restoring cell-motion capture brings wheel scrolling back.
			m.selectMode = !m.selectMode
			if m.selectMode {
				m.status = "Selection mode · drag to copy · Ctrl+Y to return"
				return m, tea.DisableMouse
			}
			m.status = "Ready"
			return m, tea.EnableMouseCellMotion
		}

		command := m.composer.Update(msg)
		m.refreshSlashMenu()
		return m, command

	case tea.MouseMsg:
		if msg.Button == tea.MouseButtonWheelUp {
			m.viewport.ScrollUp(m.viewport.MouseWheelDelta)
		}
		if msg.Button == tea.MouseButtonWheelDown {
			m.viewport.ScrollDown(m.viewport.MouseWheelDelta)
		}
		return m, nil

	case appcatalog.ModelsRefreshedMsg:
		if len(msg.Models) == 0 {
			return m, nil
		}
		m.models = msg.Models
		// An open picker holds its own catalog copy. Rebuilding it with the
		// active filter keeps the overlay from showing stale models while the
		// user is still typing.
		if m.pickerOpen {
			query := m.picker.Query()
			m.picker = modelpicker.New(msg.Models, m.modelID)
			m.picker.SetQuery(query)
		}
		return m, nil

	case streamEventMsg:
		// A reset, load, or new turn bumps the generation. Any message already
		// waiting on the old channel must not mutate the replacement session.
		if msg.generation != m.streamGeneration {
			return m, nil
		}
		return m.HandleStreamEvent(msg.event)

	case spinner.TickMsg:
		var command tea.Cmd
		m.spinner, command = m.spinner.Update(msg)
		// Keep ticking only while a turn is active; the next prompt restarts it.
		if m.conversation.Streaming {
			// The spinner is also the active thought/tool marker, so the
			// transcript has to repaint on each frame.
			m.updateTranscript()
			return m, command
		}
		return m, nil
	}

	return m, nil
}

// sendPrompt owns the handoff from typing to the agent. It persists the user
// turn before starting the goroutine so a crash during the first token still
// leaves a resumable conversation.
func (m Model) sendPrompt(value string) (tea.Model, tea.Cmd) {
	prompt := strings.TrimSpace(value)
	if prompt == "" || m.conversation.Streaming {
		return m, nil
	}
	if strings.HasPrefix(prompt, "/") {
		return m.handleSlash(prompt)
	}

	history := apptranscript.History(m.conversation.Messages)
	backend, providerID, modelID := resolveModelRoute(m.models, m.modelID)
	if backend != m.session.Backend {
		// The route is the source of truth if the model was changed through the
		// config file or an older catalog. Never hand one backend a session id
		// issued by another.
		m.session.BackendSessionID = ""
		m.session.Backend = backend
		m.usage = nil
	}
	m.clearTurn()
	m.session.Model = m.modelID
	m.conversation.Messages = append(m.conversation.Messages, components.Message{
		ID:      store.NewID(),
		Role:    "user",
		Content: prompt,
	})
	if m.session.Title == "" || m.session.Title == store.DefaultTitle {
		m.session.Title = store.Title(prompt)
	}
	m.usageOpen = false
	m.pickerOpen = false
	m.composer.Reset()
	m.composer.Record(prompt)
	m.conversation.Streaming = true
	m.conversation.Responding = false
	m.status = "Working"

	events := make(chan client.Event, eventBuffer)
	decisions := make(chan client.Decision, decisionBuffer)
	questions := make(chan client.QuestionAnswer, decisionBuffer)
	ctx, cancel := context.WithCancel(context.Background())
	allowlist := m.commandAllowlist
	if allowlist == nil {
		allowlist = &sync.Map{}
		m.commandAllowlist = allowlist
	}
	m.events = events
	m.decisions = decisions
	m.questions = questions
	m.cancel = cancel
	m.updateTranscript()
	// Persist the question before the model answers. If the process dies
	// mid-stream the user can still resume and see what was asked.
	m.saveSession()

	go agent.Run(ctx, client.Request{
		Prompt:           prompt,
		FolderPath:       m.workspace,
		Model:            m.modelID,
		History:          history,
		Backend:          backend,
		ProviderID:       providerID,
		ModelID:          modelID,
		BackendSessionID: m.session.BackendSessionID,
		Decisions:        decisions,
		Questions:        questions,
		CommandAllowed: func(command string) bool {
			_, ok := allowlist.Load(command)
			return ok
		},
		AllowCommand: func(command string) {
			allowlist.Store(command, true)
		},
	}, events)

	return m, tea.Batch(waitForEvent(events, m.streamGeneration), m.spinner.Tick)
}

// handleSlash keeps the command list in the screen model because each command
// mutates a different capability: session, transcript, composer, or the
// process itself. Arguments are split once so model and resume pickers can
// open pre-filtered instead of making the user retype the query.
func (m Model) handleSlash(prompt string) (tea.Model, tea.Cmd) {
	if m.conversation.Streaming {
		return m, nil
	}
	m.composer.Reset()
	command, args := splitSlash(prompt)
	switch command {
	case "quit", "exit":
		return m, tea.Quit
	case "clear", "new", "reset":
		m.clearTurn()
		m.conversation.Messages = nil
		m.session.Reset()
		m.session.Model = m.modelID
		m.status = "Ready"
		m.usage = nil
		m.usageOpen = false
		m.pickerOpen = false
	case "models", "model", "choose":
		if len(m.models) == 0 {
			m.conversation.Messages = append(m.conversation.Messages, components.Message{
				Role:    "assistant",
				Content: "No models reported by the runtime.",
			})
			break
		}
		if args != "" && len(filterModels(m.models, args)) == 0 {
			m.conversation.Messages = append(m.conversation.Messages, components.Message{
				Role:    "assistant",
				Content: fmt.Sprintf("No models match %q.", args),
			})
			break
		}
		if exact, ok := exactModel(m.models, args); ok {
			m.assignModel(exact.ID)
			m.status = "Model: " + exact.Label
			m.updateTranscript()
			return m, nil
		}
		m.picker = modelpicker.New(m.models, m.modelID)
		m.picker.SetQuery(args)
		m.pickerOpen = true
		m.usageOpen = false
		m.status = "Select a model"
		if args != "" {
			m.status = "Select a model · " + args
		}
		m.layout()
		return m, nil
	case "resume", "sessions", "continue":
		options, err := m.session.Options()
		if err != nil {
			m.conversation.Messages = append(m.conversation.Messages, components.Message{
				Role:    "assistant",
				Content: "Could not read saved conversations.",
			})
		} else if len(options) == 0 {
			m.conversation.Messages = append(m.conversation.Messages, components.Message{
				Role:    "assistant",
				Content: "No saved conversations for this workspace.",
			})
		} else {
			picker := sessionpicker.New(options, m.session.ID)
			picker.SetQuery(args)
			m.sessionPicker = picker
			m.sessionPickerOpen = true
			m.status = "Select a conversation"
		}
	case "select", "copy":
		m.selectMode = true
		m.status = "Selection mode · drag to copy · Ctrl+Y to return"
		m.updateTranscript()
		return m, tea.DisableMouse
	case "status", "info":
		m.conversation.Messages = append(m.conversation.Messages, components.Message{
			Role: "assistant",
			Content: strings.Join([]string{
				"Model: " + m.modelID,
				"Session: " + m.session.Title + " (" + m.session.ID + ")",
				"Workspace: " + m.workspace,
				"Messages: " + fmt.Sprintf("%d", len(m.conversation.Messages)),
			}, "\n"),
		})
	case "usage":
		m.pickerOpen = false
		m.usageOpen = !m.usageOpen
		if m.usageOpen {
			m.status = "Usage"
		} else {
			m.status = "Ready"
		}
		m.layout()
		return m, nil
	case "help", "?":
		m.conversation.Messages = append(m.conversation.Messages, components.Message{
			Role: "assistant",
			Content: strings.Join([]string{
				"Commands:",
				"/new               start a new conversation",
				"/clear             clear the transcript and start new",
				"/models [query]    choose a model, optionally filtered",
				"/resume [query]    resume a conversation, optionally filtered",
				"/select            enter selection mode for copy",
				"/status            show session details",
				"/usage             show token, context, and cost usage",
				"/help              show this list",
				"/quit              exit Axon",
				"",
				"Keys: Enter send, Shift+Enter newline, Esc cancel, Ctrl+T thoughts, Ctrl+O tool output, Ctrl+C quit.",
				"Scroll with the mouse wheel or PgUp/PgDn. Ctrl+Y enters selection mode for native copy; press it again to return.",
			}, "\n"),
		})
	default:
		m.conversation.Messages = append(m.conversation.Messages, components.Message{
			Role:    "assistant",
			Content: "Unknown command. Try /help.",
		})
	}
	m.layout()
	return m, nil
}

// splitSlash separates the command from its arguments once. Commands are case
// insensitive, and trailing arguments keep their original casing because they
// are search text rather than keywords.
func splitSlash(prompt string) (string, string) {
	body := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(prompt), "/"))
	if body == "" {
		return "", ""
	}
	if index := strings.IndexAny(body, " \t\n"); index >= 0 {
		return strings.ToLower(body[:index]), strings.TrimSpace(body[index+1:])
	}
	return strings.ToLower(body), ""
}

// filterModels accepts abbreviations across the label, id, and provider so
// "/models oc beam" narrows quickly without requiring the exact model name.
// Each field is scored separately so a query cannot match across two fields by
// accident.
func filterModels(models []ai.ModelInfo, query string) []ai.ModelInfo {
	if strings.TrimSpace(query) == "" {
		return models
	}
	return fuzzy.FilterFields(models, query, func(model ai.ModelInfo) []string {
		return []string{model.Label, model.ID, model.ProviderLabel}
	})
}

// exactModel lets "/models opencode/beam-free" switch in one step. Fuzzy
// filtering still opens the picker because a near match is not safe to apply
// without letting the user confirm.
func exactModel(models []ai.ModelInfo, query string) (ai.ModelInfo, bool) {
	query = strings.TrimSpace(query)
	if query == "" {
		return ai.ModelInfo{}, false
	}
	for _, model := range models {
		if strings.EqualFold(model.ID, query) {
			return model, true
		}
	}
	return ai.ModelInfo{}, false
}

// assignModel is shared by the picker and an exact slash argument. Switching
// backends clears the provider session id because that id is meaningless to the
// backend that did not create it.
func (m *Model) assignModel(id string) {
	backend, _, _ := resolveModelRoute(m.models, id)
	if backend != m.session.Backend {
		m.session.BackendSessionID = ""
		m.session.Backend = backend
		m.usage = nil
	}
	m.modelID = id
	m.session.Model = id
	_ = configstore.Save(configstore.Config{SelectedModel: id})
}

// runSlashSelection executes the highlighted command. Reset closes the menu
// before handleSlash runs so a command that opens another overlay does not
// leave the slash list underneath it.
func (m Model) runSlashSelection() (tea.Model, tea.Cmd) {
	command, ok := m.composer.SelectedCommand()
	if !ok || m.conversation.Streaming {
		// The slash menu bypassed Enter's streaming guard, letting /new replace
		// the session while the old provider turn was still streaming events.
		return m, nil
	}
	m.composer.Open = false
	m.composer.Reset()
	m.layout()
	return m.handleSlash("/" + command.Name)
}

// refreshSlashMenu only relayouts when the menu rank changed height. Doing it
// on every keystroke would make the transcript jump while the user types.
func (m *Model) refreshSlashMenu() {
	if m.composer.RefreshMenu() {
		m.layout()
	}
}

// closeSlashMenu exits the menu without clearing the typed text, so Escape can
// dismiss the list while keeping the command in the composer.
func (m *Model) closeSlashMenu() {
	if m.composer.CloseMenu() {
		m.layout()
	}
}

// updateSessionPicker treats every printable rune as search input. The list is
// full-screen, so there is no separate search field to focus.
func (m Model) updateSessionPicker(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	switch msg.String() {
	case "esc":
		if m.sessionPicker.Query() != "" {
			m.sessionPicker.ClearQuery()
			return m, nil
		}
		m.sessionPickerOpen = false
		m.status = "Ready"
	case "up":
		m.sessionPicker.Move(-1)
	case "down":
		m.sessionPicker.Move(1)
	case "enter":
		if id := m.sessionPicker.SelectedID(); id != "" {
			m.sessionPickerOpen = false
			m.loadSession(id)
			return m, nil
		}
	case "backspace", "ctrl+h":
		m.sessionPicker.Backspace()
	case "ctrl+u":
		m.sessionPicker.ClearQuery()
	case " ":
		m.sessionPicker.AppendQuery(" ")
	default:
		if msg.Type == tea.KeyRunes && len(msg.Runes) > 0 {
			m.sessionPicker.AppendQuery(string(msg.Runes))
		}
	}
	return m, nil
}

// updatePicker writes the selected model to config as soon as it is chosen.
// The next terminal launch then starts on the model the user last used instead
// of the default Axon model. Typing edits the picker filter directly, and
// Escape clears the filter before closing the overlay.
func (m Model) updatePicker(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	switch msg.String() {
	case "esc":
		if m.picker.Query() != "" {
			m.picker.ClearQuery()
			return m, nil
		}
		m.pickerOpen = false
		m.status = "Ready"
		m.layout()
	case "up":
		m.picker.Move(-1)
	case "down":
		m.picker.Move(1)
	case "enter":
		id := m.picker.SelectedID()
		if id == "" {
			return m, nil
		}
		if !m.picker.SelectedAvailable() {
			m.status = "Model is not installed"
			return m, nil
		}
		m.assignModel(id)
		m.status = "Ready"
		m.pickerOpen = false
		m.layout()
	case "backspace", "ctrl+h":
		m.picker.Backspace()
	case "ctrl+u":
		m.picker.ClearQuery()
	case " ":
		m.picker.AppendQuery(" ")
	default:
		if msg.Type == tea.KeyRunes && len(msg.Runes) > 0 {
			m.picker.AppendQuery(string(msg.Runes))
		}
	}
	return m, nil
}

// updateApproval only accepts an allow-for-session answer when the tool offered
// it. Otherwise the TUI would grant a broader permission than the agent asked
// for.
func (m Model) updateApproval(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	decision := client.Decision{ID: m.approvalID}
	switch msg.String() {
	case "y", "enter":
		decision.Approved = true
	case "a":
		if !m.approval.AllowSession {
			return m, nil
		}
		decision.Approved = true
		decision.AllowSession = true
	case "n", "esc":
		decision.Approved = false
	default:
		return m, nil
	}

	m.sendDecision(decision)
	m.approvalOpen = false
	m.conversation.MarkApproval(decision)
	if decision.Approved {
		m.status = "Running..."
	} else {
		m.status = "Denied"
	}
	// Closing the card releases its measured rows back to the transcript.
	m.layout()
	return m, nil
}

// updateQuestion keeps answer submission in the overlay so normal composer
// keys cannot leak into the prompt while OpenCode is waiting on the response.
func (m Model) updateQuestion(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	prompt := m.question.Questions[m.questionIndex]
	switch msg.String() {
	case "up", "k":
		if len(prompt.Options) > 0 {
			m.questionSelection = (m.questionSelection - 1 + len(prompt.Options)) % len(prompt.Options)
			// The selected option's description changes the card height, so the
			// viewport has to be remeasured before the next paint.
			m.layout()
		}
	case "down", "j":
		if len(prompt.Options) > 0 {
			m.questionSelection = (m.questionSelection + 1) % len(prompt.Options)
			m.layout()
		}
	case " ":
		if prompt.Multiple && len(prompt.Options) > 0 {
			if m.questionSelections == nil {
				m.questionSelections = make(map[int]map[int]bool)
			}
			if m.questionSelections[m.questionIndex] == nil {
				m.questionSelections[m.questionIndex] = make(map[int]bool)
			}
			selected := m.questionSelections[m.questionIndex]
			selected[m.questionSelection] = !selected[m.questionSelection]
		}
	case "enter":
		answers := []string{}
		if strings.TrimSpace(m.questionInput) != "" {
			answers = []string{strings.TrimSpace(m.questionInput)}
		} else if prompt.Multiple {
			for index, selected := range m.questionSelections[m.questionIndex] {
				if selected && index < len(prompt.Options) {
					answers = append(answers, prompt.Options[index].Label)
				}
			}
		} else if len(prompt.Options) > 0 {
			answers = append(answers, prompt.Options[m.questionSelection].Label)
		}
		m.answerQuestion(answers)
	case "esc":
		m.finishQuestion(true)
	case "backspace", "ctrl+h":
		if m.questionInput != "" {
			// Trim one UTF-8 rune rather than one byte; slicing the last byte
			// leaves invalid text after any non-ASCII custom answer.
			_, size := utf8.DecodeLastRuneInString(m.questionInput)
			m.questionInput = m.questionInput[:len(m.questionInput)-size]
		}
	default:
		if msg.Type == tea.KeyRunes {
			m.questionInput += string(msg.Runes)
		}
	}
	return m, nil
}

func (m *Model) answerQuestion(answer []string) {
	if m.questionIndex >= len(m.question.Questions) {
		return
	}
	// A multi-question response is accumulated on the model through the
	// question's temporary answer rows, keeping the channel payload ordered.
	if existing := m.questionAnswers(); len(existing) == m.questionIndex {
		m.setQuestionAnswers(append(existing, answer))
	} else {
		rows := existing
		for len(rows) <= m.questionIndex {
			rows = append(rows, []string{})
		}
		rows[m.questionIndex] = answer
		m.setQuestionAnswers(rows)
	}
	if m.questionIndex+1 < len(m.question.Questions) {
		m.questionIndex++
		m.questionSelection = 0
		m.questionInput = ""
		// The next prompt can have a different option count and description,
		// so measure its card instead of keeping the previous height.
		m.layout()
		return
	}
	m.finishQuestion(false)
}

func (m *Model) finishQuestion(rejected bool) {
	if m.questions != nil {
		answers := m.questionAnswers()
		select {
		case m.questions <- client.QuestionAnswer{ID: m.question.ID, Answers: answers, Rejected: rejected}:
		default:
		}
	}
	m.clearQuestion()
	m.status = "Working..."
	m.layout()
}

func (m *Model) questionAnswers() [][]string {
	if m.questionAnswersStore == nil {
		return nil
	}
	return m.questionAnswersStore
}

func (m *Model) setQuestionAnswers(answers [][]string) {
	m.questionAnswersStore = answers
}

// openApproval creates the waiting card before the decision exists. The same
// call id turns that card into the running row, so approve and deny both update
// one visible entry instead of adding a second card later.
func (m *Model) openApproval(event client.Event) {
	m.approval = components.Approval{
		ToolName:     event.ToolName,
		Summary:      event.Summary,
		Details:      event.Details,
		AllowSession: event.AllowSession,
	}
	m.approvalID = event.ToolCallID
	m.approvalOpen = true
	m.status = "Waiting for approval"
	m.conversation.AppendWaitingTool(event)
}

func (m *Model) openQuestion(request *client.QuestionRequest) {
	if request == nil || len(request.Questions) == 0 {
		return
	}
	m.clearQuestion()
	m.question = *request
	m.questionOpen = true
	m.status = "Waiting for answer"
}

// sendDecision is deliberately non-blocking. The agent is waiting on the
// channel, so the buffer is empty in normal use; a stale decision must not
// freeze the TUI if the run was cancelled at the same moment.
func (m *Model) sendDecision(decision client.Decision) {
	if m.decisions == nil {
		return
	}
	select {
	case m.decisions <- decision:
	default:
	}
}

// updateThoughtPicker keeps Enter as the "open in transcript" action and Space
// as the in-place toggle. Mixing those two made it impossible to inspect one
// thought without losing the picker.
func (m Model) updateThoughtPicker(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	switch msg.String() {
	case "esc", "ctrl+t":
		m.conversation.ThoughtOpen = false
		m.status = "Ready"
		m.updateTranscript()
	case "up", "k":
		m.conversation.ThoughtPicker.Move(-1)
	case "down", "j":
		m.conversation.ThoughtPicker.Move(1)
	case "enter":
		option := m.conversation.ThoughtPicker.Selected()
		m.conversation.ToggleSelectedThought()
		// Closing on Enter is deliberate: the picker only has room for previews,
		// so the expanded reasoning is visible only after returning to the
		// transcript.
		m.conversation.ThoughtOpen = false
		m.status = "Ready"
		m.updateTranscript()
		m.scrollToMessage(option.Index)
	case " ":
		m.conversation.ToggleSelectedThought()
		m.conversation.RebuildThoughtPicker(m.conversation.ThoughtPicker.SelectedPosition())
		m.updateTranscript()
	case "a":
		option := m.conversation.ThoughtPicker.Selected()
		m.conversation.ToggleThinking()
		m.conversation.ThoughtOpen = false
		m.status = "Ready"
		m.updateTranscript()
		m.scrollToMessage(option.Index)
	}
	return m, nil
}

// scrollToMessage puts an expanded thought back on screen after the picker
// closes. Without it a long transcript stays pinned to the bottom and the
// reasoning the user just opened is still invisible.
func (m *Model) scrollToMessage(index int) {
	if index < 0 || index >= len(m.conversation.Messages) || m.renderer == nil {
		return
	}
	id := m.conversation.Messages[index].ID
	if id == "" {
		return
	}
	if offset, ok := m.renderer.OffsetFor(id); ok {
		m.viewport.SetYOffset(max(0, offset-1))
	}
}

// HandleStreamEvent is exported for tests that need to drive the same state
// machine the agent channel uses. It keeps tool cards, thoughts, and session
// ids in sync without starting a provider run.
func (m Model) HandleStreamEvent(event client.Event) (tea.Model, tea.Cmd) {
	switch event.Kind {
	case client.Status:
		m.status = event.Text
	case client.Thought:
		m.conversation.Responding = false
		m.conversation.AppendThought(event.Text)
		m.updateTranscript()
	case client.Delta:
		m.conversation.Responding = true
		m.conversation.CollapseThinking()
		m.conversation.AppendAssistantDelta(event.Text)
		m.updateTranscript()
	case client.ApprovalRequest:
		m.conversation.Responding = false
		m.openApproval(event)
		m.layout()
	case client.QuestionAsked:
		m.conversation.Responding = false
		m.openQuestion(event.Question)
		m.layout()
	case client.ToolStart:
		m.conversation.Responding = false
		// Thinking is complete once a tool starts; collapse it so the loader
		// moves from the thought header to the running tool card.
		m.conversation.CollapseThinking()
		m.conversation.AppendTool(event)
		m.status = "Running " + event.ToolName + "..."
		m.updateTranscript()
	case client.ToolResult:
		m.conversation.FinishTool(event)
		m.status = "Thinking..."
		m.updateTranscript()
		// Persist each completed tool card immediately. A long tool loop can
		// span many seconds, and a crash should not erase the work already done.
		m.saveSession()
	case client.Usage:
		if event.Usage == nil {
			break
		}
		merged := *event.Usage
		// Context usage is fetched separately and can fail on older servers.
		// Keeping the previous percentage avoids a footer that blinks between
		// token counts and a missing context bar on every step.
		if m.usage != nil && merged.ContextLimit == 0 {
			merged.ContextMeasured = m.usage.ContextMeasured
			merged.ContextLimit = m.usage.ContextLimit
			merged.ContextEstimated = m.usage.ContextEstimated
		}
		m.usage = &merged
	case client.Session:
		// Persist the provider session as soon as it exists. A crash during the
		// first answer would otherwise leave a resumable transcript that cannot
		// continue on the provider side.
		m.session.BackendSessionID = event.BackendSessionID
		m.saveSession()
	case client.Done:
		m.finishStream("Ready")
		return m, nil
	case client.Cancelled:
		m.finishStream("Cancelled")
		return m, nil
	case client.Error:
		m.conversation.AppendError(event.Text)
		m.finishStream("Error")
		return m, nil
	}

	if m.conversation.Streaming && m.events != nil {
		return m, waitForEvent(m.events, m.streamGeneration)
	}
	return m, nil
}

// clearApproval drops the pending tool confirmation. Resetting the request id
// matters because a stale approval action must never match the next tool call.
func (m *Model) clearApproval() {
	m.approvalOpen = false
	m.approval = components.Approval{}
	m.approvalID = ""
}

// clearQuestion resets every multi-prompt cursor, selection, and custom input.
// Leaving questionIndex from a prior prompt could open the next form out of
// bounds or skip its first prompt.
func (m *Model) clearQuestion() {
	m.questionOpen = false
	m.question = client.QuestionRequest{}
	m.questionIndex = 0
	m.questionSelection = 0
	m.questionAnswersStore = nil
	m.questionInput = ""
	m.questionSelections = nil
}

// clearTurn cancels a live provider turn and drops every piece of per-turn UI
// state. Bumping the generation makes already-scheduled waitForEvent commands
// from the old stream harmless after a reset or session swap.
func (m *Model) clearTurn() {
	// Cancel before clearing the channels so the agent goroutine stops
	// producing events for a turn the model is about to discard.
	if m.cancel != nil {
		m.cancel()
	}
	// The Bubble Tea runtime may already hold a waitForEvent command from the
	// old channel. Its generation tag becomes stale after this increment.
	m.streamGeneration++
	m.conversation.Streaming = false
	m.conversation.Responding = false
	m.conversation.ThoughtOpen = false
	m.cancel = nil
	m.events = nil
	m.decisions = nil
	m.questions = nil
	// Approval and question prompts belong to the old stream and must not
	// survive into a reset session or a newly loaded conversation.
	m.clearApproval()
	m.clearQuestion()
}

// finishStream collapses the live thought block and persists the turn before
// clearing the channel. Saving here is what makes cancel and error paths
// resumable instead of leaving a half-written conversation in memory only.
func (m *Model) finishStream(status string) {
	m.conversation.CollapseThinking()
	m.clearTurn()
	m.status = status
	m.layout()
	m.saveSession()
}

// loadSession installs the saved rows and the model that produced them. The
// provider id travels separately because the model picker can change the
// backend before the next prompt.
func (m *Model) loadSession(id string) {
	messages, err := m.session.Load(id)
	if err != nil {
		m.status = "Could not load conversation"
		return
	}
	// Loading replaces the visible conversation, so any active stream and its
	// approval or question prompts have to be torn down first. Otherwise old
	// events could append to or stamp a provider id onto the loaded session.
	m.clearTurn()
	m.conversation.Messages = messages
	if m.session.Model != "" {
		m.modelID = m.session.Model
	}
	m.status = "Ready"
	m.usage = nil
	m.usageOpen = false
	m.layout()
}

// saveSession is deliberately fire-and-forget. Losing a write is bad, but
// blocking the stream on SQLite would stall the answer the user is watching.
func (m *Model) saveSession() {
	if err := m.session.Save(m.conversation.Messages); err != nil {
		m.status = "Could not save conversation"
	}
}
