// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package bridge

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
)

func rpcCall(t *testing.T, url, token string, payload map[string]any) (int, map[string]any) {
	t.Helper()
	encoded, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("encode request: %v", err)
	}
	request, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(encoded))
	if err != nil {
		t.Fatalf("build request: %v", err)
	}
	request.Header.Set("Authorization", "Bearer "+token)
	request.Header.Set("Content-Type", "application/json")
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatalf("bridge request: %v", err)
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusNoContent || response.StatusCode == http.StatusAccepted {
		return response.StatusCode, nil
	}
	var body map[string]any
	if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	return response.StatusCode, body
}

func TestBridgeListsAndRunsLocalTools(t *testing.T) {
	t.Setenv("AXON_STATE_DIR", t.TempDir())
	url, token, err := Ensure()
	if err != nil {
		t.Fatalf("start bridge: %v", err)
	}
	status, listed := rpcCall(t, url, token, map[string]any{
		"jsonrpc": "2.0",
		"id":      1,
		"method":  "tools/list",
	})
	if status != http.StatusOK {
		t.Fatalf("tools/list status = %d", status)
	}
	rawTools, _ := json.Marshal(listed["result"])
	for _, name := range []string{
		"write_file", "create_directory", "run_command", "open_pdf",
		"planning_list", "planning_board_create", "planning_board_update",
	} {
		if !strings.Contains(string(rawTools), name) {
			t.Fatalf("tools/list missing %s: %s", name, rawTools)
		}
	}

	fileRoot := t.TempDir()
	events := make([]client.Event, 0, 4)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// The bridge generates the approval id, so respond from a goroutine after
	// it emits the approval request.
	approvalSeen := make(chan client.Event, 1)
	decisionChannel := make(chan client.Decision, 1)
	runCtx := &Context{
		RunContext: ctx,
		FolderPath: fileRoot,
		Emit: func(event client.Event) error {
			events = append(events, event)
			if event.Kind == client.ApprovalRequest {
				approvalSeen <- event
			}
			return nil
		},
		Decisions: decisionChannel,
	}
	SetContext(runCtx)
	defer ClearContext(runCtx)

	go func() {
		approval := <-approvalSeen
		decisionChannel <- client.Decision{ID: approval.ToolCallID, Approved: true}
	}()

	status, called := rpcCall(t, url, token, map[string]any{
		"jsonrpc": "2.0",
		"id":      2,
		"method":  "tools/call",
		"params": map[string]any{
			"name":      "write_file",
			"arguments": map[string]any{"path": "notes/plan.md", "content": "remember this"},
		},
	})
	if status != http.StatusOK {
		t.Fatalf("tools/call status = %d", status)
	}
	if result, _ := called["result"].(map[string]any); result["isError"] == true {
		t.Fatalf("write_file failed: %#v", result)
	}
	written, err := os.ReadFile(filepath.Join(fileRoot, "notes", "plan.md"))
	if err != nil {
		t.Fatalf("read written file: %v", err)
	}
	if string(written) != "remember this" {
		t.Fatalf("written content = %q", written)
	}
	if len(events) == 0 || events[0].Kind != client.ApprovalRequest {
		t.Fatalf("events = %#v", events)
	}
	planningStatus, planningResult := rpcCall(t, url, token, map[string]any{
		"jsonrpc": "2.0",
		"id":      3,
		"method":  "tools/call",
		"params":  map[string]any{"name": "planning_list", "arguments": map[string]any{}},
	})
	if planningStatus != http.StatusOK {
		t.Fatalf("planning tools/call status = %d", planningStatus)
	}
	result, _ := planningResult["result"].(map[string]any)
	content, _ := result["content"].([]any)
	if len(content) != 1 || content[0].(map[string]any)["text"] != "[]" {
		t.Fatalf("planning_list result = %#v", result)
	}
}

func TestBridgeRejectsMissingToken(t *testing.T) {
	url, _, err := Ensure()
	if err != nil {
		t.Fatalf("start bridge: %v", err)
	}
	response, err := http.Post(url, "application/json", strings.NewReader("{}"))
	if err != nil {
		t.Fatalf("post: %v", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusNotFound {
		t.Fatalf("unauthorized status = %d", response.StatusCode)
	}
}
