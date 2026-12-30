// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package tests

import (
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/app"
	appcatalog "github.com/GordenArcher/axon-core/internal/agentcli/tui/app/catalog"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	"github.com/GordenArcher/axon-core/internal/ai"
	store "github.com/GordenArcher/axon-core/internal/sessions"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/x/ansi"
)

func sizedModel(t *testing.T, resume bool, sessions *store.Store) app.Model {
	t.Helper()
	model := app.NewModel("/tmp/axon", "axon-code", nil, resume, sessions, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 45})
	return updated.(app.Model)
}

func press(model app.Model, key tea.KeyType) (app.Model, tea.Cmd) {
	updated, command := model.Update(tea.KeyMsg{Type: key})
	return updated.(app.Model), command
}

func pressRune(model app.Model, value rune) app.Model {
	updated, _ := model.Update(tea.KeyMsg{Type: tea.KeyRunes, Runes: []rune{value}})
	return updated.(app.Model)
}

func typeText(model app.Model, text string) app.Model {
	for _, character := range text {
		updated, _ := model.Update(tea.KeyMsg{
			Type:  tea.KeyRunes,
			Runes: []rune{character},
		})
		model = updated.(app.Model)
	}
	return model
}

func TestSelectionModeTogglesMouseCapture(t *testing.T) {
	model := sizedModel(t, false, nil)

	model, command := press(model, tea.KeyCtrlY)
	if command == nil {
		t.Fatal("Ctrl+Y did not issue a mouse command")
	}
	if !strings.Contains(model.View(), "Selection mode") {
		t.Fatalf("selection mode missing from view:\n%s", model.View())
	}

	model, command = press(model, tea.KeyCtrlY)
	if command == nil {
		t.Fatal("leaving selection mode did not issue a mouse command")
	}
	if strings.Contains(model.View(), "Selection mode") {
		t.Fatalf("selection mode survived the second toggle:\n%s", model.View())
	}
}

func TestApprovalOverlayClosesOnDeny(t *testing.T) {
	model := sizedModel(t, false, nil)
	updated, _ := model.HandleStreamEvent(client.Event{
		Kind:       client.ApprovalRequest,
		ToolCallID: "call-1",
		ToolName:   "run_command",
		Arguments:  `{"command":"rm -rf build"}`,
		Summary:    "rm -rf build",
		Details:    "Remove the build folder",
	})
	model = updated.(app.Model)

	if !strings.Contains(ansi.Strip(model.View()), "Approval required") {
		t.Fatalf("approval overlay did not open:\n%s", model.View())
	}

	model = pressRune(model, 'n')
	if strings.Contains(ansi.Strip(model.View()), "Approval required") {
		t.Fatalf("approval overlay stayed open:\n%s", model.View())
	}
}

func TestSlashStatusAndNewSession(t *testing.T) {
	model := sizedModel(t, false, nil)
	model = typeText(model, "/status")
	model, _ = press(model, tea.KeyEnter)
	view := ansi.Strip(model.View())
	if !strings.Contains(view, "Model: axon-code") ||
		!strings.Contains(view, "Workspace:") ||
		!strings.Contains(view, "/tmp/axon") {
		t.Fatalf("status command output missing:\n%s", view)
	}

	model = typeText(model, "/new")
	model, _ = press(model, tea.KeyEnter)
	if strings.Contains(ansi.Strip(model.View()), "Model: axon-code") {
		t.Fatalf("/new did not clear the transcript:\n%s", model.View())
	}
}

func TestSlashModelSelectsExactIDImmediately(t *testing.T) {
	catalog := []ai.ModelInfo{
		{ID: "axon-code", Label: "Axon Code", ProviderLabel: "Axon models", Available: true},
		{
			ID:            "opencode/beam-free",
			Label:         "Beam Free",
			ProviderLabel: "OpenCode",
			Backend:       "opencode",
			ProviderID:    "opencode",
			ModelID:       "beam-free",
			Available:     true,
		},
	}
	model := app.NewModel("/tmp/axon", "axon-code", catalog, false, nil, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 45})
	model = updated.(app.Model)
	model = typeText(model, "/models opencode/beam-free")
	model, _ = press(model, tea.KeyEnter)

	view := ansi.Strip(model.View())
	if !strings.Contains(view, "Model: Beam Free") {
		t.Fatalf("exact model id did not select immediately:\n%s", view)
	}
	if strings.Contains(view, "Models\n") {
		t.Fatalf("exact model id still opened the picker:\n%s", view)
	}
}

func TestSlashModelFiltersCatalog(t *testing.T) {
	catalog := []ai.ModelInfo{
		{ID: "axon-code", Label: "Axon Code", ProviderLabel: "Axon models", Available: true},
		{
			ID:            "opencode/beam-free",
			Label:         "Beam Free",
			ProviderLabel: "OpenCode",
			Backend:       "opencode",
			ProviderID:    "opencode",
			ModelID:       "beam-free",
			Available:     true,
		},
	}
	model := app.NewModel("/tmp/axon", "axon-code", catalog, false, nil, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 45})
	model = updated.(app.Model)
	model = typeText(model, "/models beam")
	model, _ = press(model, tea.KeyEnter)

	view := ansi.Strip(model.View())
	if !strings.Contains(view, "Beam Free") {
		t.Fatalf("model picker did not receive the filtered catalog:\n%s", view)
	}
	if strings.Contains(view, "Axon Code") {
		t.Fatalf("model picker ignored the query and showed every model:\n%s", view)
	}
}

func TestSlashModelReportsEmptyFilter(t *testing.T) {
	catalog := []ai.ModelInfo{
		{ID: "axon-code", Label: "Axon Code", ProviderLabel: "Axon models", Available: true},
	}
	model := app.NewModel("/tmp/axon", "axon-code", catalog, false, nil, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 45})
	model = updated.(app.Model)
	model = typeText(model, "/models zzz")
	model, _ = press(model, tea.KeyEnter)

	if !strings.Contains(ansi.Strip(model.View()), `No models match "zzz".`) {
		t.Fatalf("empty model filter did not explain itself:\n%s", model.View())
	}
}

func TestModelsPickerFiltersWhileTyping(t *testing.T) {
	catalog := []ai.ModelInfo{
		{ID: "axon-code", Label: "Axon Code", ProviderLabel: "Axon models", Available: true},
		{
			ID:            "opencode/beam-free",
			Label:         "Beam Free",
			ProviderLabel: "OpenCode",
			Backend:       "opencode",
			ProviderID:    "opencode",
			ModelID:       "beam-free",
			Available:     true,
		},
		{
			ID:            "opencode/other",
			Label:         "Other",
			ProviderLabel: "OpenCode",
			Backend:       "opencode",
			ProviderID:    "opencode",
			ModelID:       "other",
			Available:     true,
		},
	}
	model := app.NewModel("/tmp/axon", "axon-code", catalog, false, nil, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 45})
	model = updated.(app.Model)
	model = typeText(model, "/models")
	model, _ = press(model, tea.KeyEnter)

	model = typeText(model, "beam")
	view := ansi.Strip(model.View())
	if !strings.Contains(view, "Filter  beam") || !strings.Contains(view, "Beam Free") {
		t.Fatalf("typed filter did not narrow models:\n%s", view)
	}
	if !strings.Contains(view, "█████╗") {
		t.Fatalf("model picker hid the empty transcript wordmark:\n%s", view)
	}
	if strings.Contains(view, "Axon Code") || strings.Contains(view, "Other") {
		t.Fatalf("filtered picker still shows non-matching models:\n%s", view)
	}

	model = typeText(model, "zzz")
	if !strings.Contains(ansi.Strip(model.View()), `No models match "beamzzz".`) {
		t.Fatalf("empty filter did not explain itself:\n%s", model.View())
	}

	model, _ = press(model, tea.KeyEsc)
	if strings.Contains(ansi.Strip(model.View()), "Filter  beamzzz") {
		t.Fatalf("Escape did not clear the picker filter:\n%s", model.View())
	}
	model, _ = press(model, tea.KeyEsc)
	if strings.Contains(ansi.Strip(model.View()), "Filter  ") {
		t.Fatalf("second Escape did not close the picker:\n%s", model.View())
	}
}

func TestSlashUsageShowsReportedCounters(t *testing.T) {
	model := sizedModel(t, false, nil)
	updated, _ := model.HandleStreamEvent(client.Event{
		Kind: client.Usage,
		Usage: &client.UsageInfo{
			InputTokens:      1_200,
			OutputTokens:     300,
			ReasoningTokens:  40,
			CacheReadTokens:  800,
			CacheWriteTokens: 100,
			CostUSD:          0.0042,
			ContextMeasured:  34_000,
			ContextLimit:     100_000,
			ContextEstimated: true,
		},
	})
	model = updated.(app.Model)
	model = typeText(model, "/usage")
	model, _ = press(model, tea.KeyEnter)

	view := ansi.Strip(model.View())
	for _, expected := range []string{
		"Input tokens: 1200",
		"Output tokens: 300",
		"Reasoning tokens: 40",
		"Cache read: 800",
		"Cache write: 100",
		"Context: 34000 / 100000 (34%, estimated)",
		"Cost: $0.0042",
	} {
		if !strings.Contains(view, expected) {
			t.Fatalf("usage report is missing %q:\n%s", expected, view)
		}
	}
	if !strings.Contains(view, "█████╗") {
		t.Fatalf("usage panel hid the empty transcript wordmark:\n%s", view)
	}
	model, _ = press(model, tea.KeyEsc)
	if strings.Contains(ansi.Strip(model.View()), "Input tokens: 1200") {
		t.Fatalf("Escape did not close the usage panel:\n%s", model.View())
	}
}

func TestSlashUsageWithoutReportedUsage(t *testing.T) {
	model := sizedModel(t, false, nil)
	model = typeText(model, "/usage")
	model, _ = press(model, tea.KeyEnter)

	if !strings.Contains(ansi.Strip(model.View()), "No usage reported for this session yet.") {
		t.Fatalf("empty usage report was missing:\n%s", model.View())
	}
}

func TestModelsRefreshedMessageUpdatesCatalog(t *testing.T) {
	catalog := []ai.ModelInfo{
		{ID: "axon-code", Label: "Axon Code", ProviderLabel: "Axon models", Available: true},
	}
	model := app.NewModel("/tmp/axon", "axon-code", catalog, false, nil, "", "")
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 45})
	model = updated.(app.Model)

	updated, _ = model.Update(appcatalog.ModelsRefreshedMsg{
		Models: []ai.ModelInfo{
			{ID: "axon-code", Label: "Axon Code", ProviderLabel: "Axon models", Available: true},
			{
				ID:            "opencode/fresh",
				Label:         "Fresh",
				ProviderLabel: "OpenCode",
				Backend:       "opencode",
				ProviderID:    "opencode",
				ModelID:       "fresh",
				Available:     true,
			},
		},
	})
	model = updated.(app.Model)

	model = typeText(model, "/models opencode/fresh")
	model, _ = press(model, tea.KeyEnter)
	if !strings.Contains(ansi.Strip(model.View()), "Model: Fresh") {
		t.Fatalf("refreshed model was not selectable:\n%s", model.View())
	}
}

func TestSlashResumeSeedsSearchQuery(t *testing.T) {
	sessions, err := store.OpenAt(filepath.Join(t.TempDir(), "sessions.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() {
		_ = sessions.Close()
	})
	for _, record := range []store.Session{
		{ID: "s1", Workspace: "/tmp/axon", Title: "Alpha conversation", CreatedAt: time.Now()},
		{ID: "s2", Workspace: "/tmp/axon", Title: "Beta conversation", CreatedAt: time.Now()},
	} {
		if err := sessions.UpsertSession(record); err != nil {
			t.Fatalf("upsert session: %v", err)
		}
	}

	model := sizedModel(t, false, sessions)
	model = typeText(model, "/resume beta")
	model, _ = press(model, tea.KeyEnter)

	view := ansi.Strip(model.View())
	if !strings.Contains(view, "Beta conversation") {
		t.Fatalf("resume picker is missing the matching session:\n%s", view)
	}
	if strings.Contains(view, "Alpha conversation") {
		t.Fatalf("resume picker did not apply the seeded query:\n%s", view)
	}
	if !strings.Contains(view, "Search  beta") {
		t.Fatalf("resume picker did not show the seeded query:\n%s", view)
	}
}

func TestDirectResumeSessionIDSkipsPicker(t *testing.T) {
	sessions, err := store.OpenAt(filepath.Join(t.TempDir(), "sessions.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() {
		_ = sessions.Close()
	})
	if err := sessions.UpsertSession(store.Session{
		ID:        "saved-session",
		Workspace: "/tmp/axon",
		Title:     "Saved conversation",
		Model:     "opencode/beam-free",
		CreatedAt: time.Now(),
	}); err != nil {
		t.Fatalf("upsert session: %v", err)
	}

	model := app.NewModel(
		"/tmp/axon",
		"axon-code",
		nil,
		true,
		sessions,
		"",
		"saved-session",
	)
	updated, _ := model.Update(tea.WindowSizeMsg{Width: 100, Height: 45})
	view := ansi.Strip(updated.(app.Model).View())
	if strings.Contains(view, "type to search") {
		t.Fatalf("direct resume opened the picker instead of the session:\n%s", view)
	}
	if !strings.Contains(view, "opencode/beam-free") {
		t.Fatalf("direct resume did not load the saved model:\n%s", view)
	}
}

func TestComposerHintsAreRightAligned(t *testing.T) {
	model := sizedModel(t, false, nil)
	for _, line := range strings.Split(ansi.Strip(model.View()), "\n") {
		if !strings.Contains(line, "enter send") {
			continue
		}
		if !strings.HasPrefix(line, " ") {
			t.Fatalf("hints are not right-aligned: %q", line)
		}
		if strings.TrimRight(line, " ") != line {
			t.Fatalf("hints have trailing whitespace: %q", line)
		}
		for _, expected := range []string{
			"enter send",
			"⇧↵ newline",
			"esc cancel",
			"⌃T thoughts",
			"⌃O output",
			"⌃Y select",
		} {
			if !strings.Contains(line, expected) {
				t.Fatalf("hints dropped %q at width 100: %q", expected, line)
			}
		}
		return
	}
	t.Fatal("composer hints are missing from the view")
}

func TestSlashMenuOverlayKeepsTranscriptAndStatusFixed(t *testing.T) {
	model := sizedModel(t, false, nil)
	before := strings.Split(ansi.Strip(model.View()), "\n")
	model = typeText(model, "/")
	after := strings.Split(ansi.Strip(model.View()), "\n")
	if len(before) != len(after) {
		t.Fatalf("view line count changed: %d -> %d", len(before), len(after))
	}
	for _, needle := range []string{"█████╗", "Ready"} {
		beforeIndex := -1
		for index, line := range before {
			if strings.Contains(line, needle) {
				beforeIndex = index
				break
			}
		}
		afterIndex := -1
		for index, line := range after {
			if strings.Contains(line, needle) {
				afterIndex = index
				break
			}
		}
		if beforeIndex < 0 || beforeIndex != afterIndex {
			t.Fatalf("%q moved from line %d to %d", needle, beforeIndex, afterIndex)
		}
	}
	if !strings.Contains(strings.Join(after, "\n"), "Commands") {
		t.Fatalf("slash menu did not open:\n%s", strings.Join(after, "\n"))
	}
}

func TestStatusSitsBetweenTranscriptAndComposer(t *testing.T) {
	model := sizedModel(t, false, nil)
	view := ansi.Strip(model.View())
	transcriptIndex := strings.Index(view, "█████╗")
	statusIndex := strings.Index(view, "Ready")
	composerIndex := strings.Index(view, "Ask Axon...")
	if transcriptIndex < 0 || statusIndex < 0 || composerIndex < 0 {
		t.Fatalf("transcript, status, or composer missing:\n%s", view)
	}
	if statusIndex < transcriptIndex || statusIndex > composerIndex {
		t.Fatalf("status should sit between transcript and composer:\n%s", view)
	}
}

func TestApprovalModalShowsAllDetailsAndRestoresLayout(t *testing.T) {
	model := sizedModel(t, false, nil)
	updated, _ := model.HandleStreamEvent(client.Event{
		Kind:         client.ApprovalRequest,
		ToolCallID:   "call-1",
		ToolName:     "run_command",
		Summary:      "rm -rf build",
		Details:      "first detail\nsecond detail\nthird detail\nfourth detail",
		AllowSession: true,
	})
	model = updated.(app.Model)

	view := ansi.Strip(model.View())
	if lines := strings.Split(view, "\n"); len(lines) != 45 {
		t.Fatalf("approval frame lines = %d, want 45:\n%s", len(lines), view)
	}
	for _, expected := range []string{
		"first detail",
		"second detail",
		"third detail",
		"fourth detail",
		"a allow for this session",
		"n/esc deny",
	} {
		if !strings.Contains(view, expected) {
			t.Fatalf("approval modal is missing %q:\n%s", expected, view)
		}
	}
	if strings.Contains(view, "enter send") {
		t.Fatalf("approval modal still shows composer hints:\n%s", view)
	}

	model = pressRune(model, 'n')
	view = ansi.Strip(model.View())
	if lines := strings.Split(view, "\n"); len(lines) != 45 {
		t.Fatalf("frame lines after deny = %d, want 45:\n%s", len(lines), view)
	}
	if strings.Contains(view, "Approval required") || !strings.Contains(view, "enter send") {
		t.Fatalf("composer layout did not return after denying:\n%s", view)
	}
}

func TestQuestionModalFitsOptionsAndReflowsOnSelection(t *testing.T) {
	model := sizedModel(t, false, nil)
	updated, _ := model.HandleStreamEvent(client.Event{
		Kind: client.QuestionAsked,
		Question: &client.QuestionRequest{
			ID: "question-1",
			Questions: []client.QuestionPrompt{{
				Header:   "Storage",
				Question: "Where should sessions be stored?",
				Options: []client.QuestionOption{
					{Label: "SQLite", Description: "Single file in the workspace"},
					{Label: "Memory", Description: "Cleared when Axon exits"},
					{Label: "Remote", Description: "Stored on a server"},
				},
				Custom: true,
			}},
		},
	})
	model = updated.(app.Model)

	view := ansi.Strip(model.View())
	if lines := strings.Split(view, "\n"); len(lines) != 45 {
		t.Fatalf("question frame lines = %d, want 45:\n%s", len(lines), view)
	}
	for _, expected := range []string{
		"SQLite",
		"Memory",
		"Remote",
		"Single file in the workspace",
		"Enter answer",
	} {
		if !strings.Contains(view, expected) {
			t.Fatalf("question modal is missing %q:\n%s", expected, view)
		}
	}
	if strings.Contains(view, "enter send") {
		t.Fatalf("question modal still shows composer hints:\n%s", view)
	}

	model, _ = press(model, tea.KeyDown)
	view = ansi.Strip(model.View())
	if !strings.Contains(view, "Cleared when Axon exits") ||
		strings.Contains(view, "Single file in the workspace") {
		t.Fatalf("selected question description did not follow selection:\n%s", view)
	}
	if lines := strings.Split(view, "\n"); len(lines) != 45 {
		t.Fatalf("frame lines after selection = %d, want 45:\n%s", len(lines), view)
	}

	model, _ = press(model, tea.KeyEsc)
	view = ansi.Strip(model.View())
	if strings.Contains(view, "Axon needs an answer") || !strings.Contains(view, "enter send") {
		t.Fatalf("question modal did not release its layout:\n%s", view)
	}
}

func TestNarrowViewClampsComposerAndModals(t *testing.T) {
	for _, size := range []struct {
		width  int
		height int
	}{
		{width: 24, height: 24},
		{width: 30, height: 24},
		{width: 40, height: 24},
		{width: 80, height: 14},
	} {
		model := app.NewModel("/tmp/axon", "axon-code", nil, false, nil, "", "")
		updated, _ := model.Update(tea.WindowSizeMsg{Width: size.width, Height: size.height})
		model = updated.(app.Model)
		updated, _ = model.HandleStreamEvent(client.Event{
			Kind:       client.ApprovalRequest,
			ToolCallID: "call-1",
			ToolName:   "run_command",
			Summary:    "a very long command that should be truncated instead of overflowing",
			Details:    "first detail line\nsecond detail line\nthird detail line",
		})
		model = updated.(app.Model)

		view := ansi.Strip(model.View())
		lines := strings.Split(view, "\n")
		if len(lines) != size.height {
			t.Fatalf("%dx%d view lines = %d:\n%s", size.width, size.height, len(lines), view)
		}
		for index, line := range lines {
			if ansi.StringWidth(line) > size.width {
				t.Fatalf("%dx%d line %d exceeds width: %q", size.width, size.height, index, line)
			}
		}
	}
}

func TestSessionPickerHidesComposer(t *testing.T) {
	sessions, err := store.OpenAt(filepath.Join(t.TempDir(), "sessions.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() {
		_ = sessions.Close()
	})
	if err := sessions.UpsertSession(store.Session{
		ID:        "s1",
		Workspace: "/tmp/axon",
		Title:     "Saved conversation",
		CreatedAt: time.Now(),
	}); err != nil {
		t.Fatalf("upsert session: %v", err)
	}

	model := sizedModel(t, true, sessions)
	view := ansi.Strip(model.View())
	for _, forbidden := range []string{"Ask Axon...", "╭", "╰", "enter send"} {
		if strings.Contains(view, forbidden) {
			t.Fatalf("session picker still renders the composer %q:\n%s", forbidden, view)
		}
	}
	if !strings.Contains(view, "Saved conversation") {
		t.Fatalf("session picker is missing its list:\n%s", view)
	}
}
