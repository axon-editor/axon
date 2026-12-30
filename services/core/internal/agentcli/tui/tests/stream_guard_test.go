// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package tests

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/app"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/x/ansi"
)

func TestSlashMenuIgnoresCommandsDuringStream(t *testing.T) {
	const token = "test-token"
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		switch request.URL.Path {
		case "/health":
			challenge := request.Header.Get("X-Axon-Challenge")
			mac := hmac.New(sha256.New, []byte(token))
			_, _ = mac.Write([]byte(challenge))
			writer.Header().Set("X-Axon-Core-Proof", hex.EncodeToString(mac.Sum(nil)))
			writer.WriteHeader(http.StatusOK)
		case "/ai/tool-definitions":
			_, _ = fmt.Fprint(writer, `{"status":"success","data":[]}`)
		case "/ai/chat/stream":
			http.Error(writer, "offline", http.StatusServiceUnavailable)
		default:
			http.NotFound(writer, request)
		}
	}))
	defer server.Close()

	parsed, err := url.Parse(server.URL)
	if err != nil {
		t.Fatalf("parse test server url: %v", err)
	}
	stateDirectory := t.TempDir()
	t.Setenv("HOME", t.TempDir())
	t.Setenv("AXON_STATE_DIR", stateDirectory)
	t.Setenv("AXON_CORE_TOKEN", "")
	if err := os.WriteFile(filepath.Join(stateDirectory, "core.port"), []byte(parsed.Port()), 0o644); err != nil {
		t.Fatalf("write core port: %v", err)
	}
	if err := os.WriteFile(filepath.Join(stateDirectory, "core.token"), []byte(token), 0o644); err != nil {
		t.Fatalf("write core token: %v", err)
	}

	model := sizedModel(t, false, nil)
	model = typeText(model, "hello")
	model, _ = press(model, tea.KeyEnter)
	model = typeText(model, "/new")
	model, _ = press(model, tea.KeyEnter)

	view := ansi.Strip(model.View())
	if !strings.Contains(view, "hello") {
		t.Fatalf("/new cleared the transcript while the turn was streaming:\n%s", view)
	}
	if !strings.Contains(view, "Working...") {
		t.Fatalf("slash selection changed the streaming status:\n%s", view)
	}
}

func TestQuestionBackspaceRemovesWholeRune(t *testing.T) {
	model := sizedModel(t, false, nil)
	updated, _ := model.HandleStreamEvent(client.Event{
		Kind: client.QuestionAsked,
		Question: &client.QuestionRequest{
			ID:        "question-1",
			SessionID: "session-1",
			Questions: []client.QuestionPrompt{{
				Header:   "Name",
				Question: "What is your name?",
				Custom:   true,
				Options:  []client.QuestionOption{{Label: "Default"}},
			}},
		},
	})
	model = updated.(app.Model)
	model = typeText(model, "éé")
	model, _ = press(model, tea.KeyBackspace)
	model = typeText(model, "Z")

	view := ansi.Strip(model.View())
	if !strings.Contains(view, "Custom: éZ") {
		t.Fatalf("backspace corrupted the non-ASCII answer:\n%s", view)
	}
}
