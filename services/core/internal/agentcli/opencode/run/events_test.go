// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package run

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	opencodeclient "github.com/GordenArcher/axon-core/internal/agentcli/opencode/client"
	opencodeServer "github.com/GordenArcher/axon-core/internal/agentcli/opencode/server"
	tuiclient "github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
)

func newTestHandler() (*handler, *[]tuiclient.Event) {
	collected := make([]tuiclient.Event, 0, 8)
	handler := newHandler(
		context.Background(),
		nil,
		"session-1",
		func(event tuiclient.Event) error {
			collected = append(collected, event)
			return nil
		},
		nil,
		nil,
	)
	return handler, &collected
}

func TestHandlerMapsTextThoughtAndStatus(t *testing.T) {
	handler, collected := newTestHandler()

	for _, event := range []opencodeclient.Event{
		{Type: "session.reasoning.delta", Data: map[string]any{"sessionID": "session-1", "delta": "plan"}},
		{Type: "session.text.delta", Data: map[string]any{"sessionID": "session-1", "delta": "answer"}},
		{Type: "session.step.started", Data: map[string]any{"sessionID": "session-1"}},
	} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}

	if len(*collected) != 3 {
		t.Fatalf("event count = %d", len(*collected))
	}
	if (*collected)[0].Kind != tuiclient.Thought || (*collected)[0].Text != "plan" {
		t.Fatalf("thought event = %#v", (*collected)[0])
	}
	if (*collected)[1].Kind != tuiclient.Delta || (*collected)[1].Text != "answer" {
		t.Fatalf("delta event = %#v", (*collected)[1])
	}
	if (*collected)[2].Kind != tuiclient.Status {
		t.Fatalf("status event = %#v", (*collected)[2])
	}
}

func TestHandlerIgnoresOtherSessions(t *testing.T) {
	handler, collected := newTestHandler()

	err := handler.handle(opencodeclient.Event{
		Type: "session.text.delta",
		Data: map[string]any{"sessionID": "another", "delta": "hidden"},
	})
	if err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if len(*collected) != 0 {
		t.Fatalf("other session leaked %#v", *collected)
	}
}

func TestHandlerPairsToolStartAndResult(t *testing.T) {
	handler, collected := newTestHandler()

	for _, event := range []opencodeclient.Event{
		{Type: "session.tool.input.started", Data: map[string]any{"sessionID": "session-1", "id": "tool-1", "name": "read"}},
		{Type: "session.tool.called", Data: map[string]any{"sessionID": "session-1", "id": "tool-1", "input": map[string]any{"path": "README.md"}}},
		{Type: "session.tool.success", Data: map[string]any{"sessionID": "session-1", "id": "tool-1", "content": []any{map[string]any{"text": "hello"}}}},
	} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}

	if len(*collected) != 2 {
		t.Fatalf("event count = %d", len(*collected))
	}
	start := (*collected)[0]
	if start.Kind != tuiclient.ToolStart || start.ToolName != "read" {
		t.Fatalf("tool start = %#v", start)
	}
	result := (*collected)[1]
	if result.Kind != tuiclient.ToolResult || !result.OK || result.Result != "hello" {
		t.Fatalf("tool result = %#v", result)
	}
}

func TestHandlerFinishesOnExecutionSucceeded(t *testing.T) {
	handler, collected := newTestHandler()

	if err := handler.handle(opencodeclient.Event{
		Type: "session.execution.succeeded",
		Data: map[string]any{"sessionID": "session-1"},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if !handler.done {
		t.Fatal("handler did not mark the run done")
	}
	if len(*collected) != 1 || (*collected)[0].Kind != tuiclient.Done {
		t.Fatalf("done event = %#v", *collected)
	}
}

func TestHandlerEmitsSessionUsageTotals(t *testing.T) {
	handler, collected := newTestHandler()

	err := handler.handle(opencodeclient.Event{
		Type: "session.usage.updated",
		Data: map[string]any{
			"sessionID": "session-1",
			"cost":      0.0125,
			"tokens": map[string]any{
				"input":     1200,
				"output":    300,
				"reasoning": 40,
				"cache":     map[string]any{"read": 800, "write": 100},
			},
		},
	})
	if err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if len(*collected) != 1 || (*collected)[0].Kind != tuiclient.Usage {
		t.Fatalf("usage event = %#v", *collected)
	}
	usage := (*collected)[0].Usage
	if usage == nil {
		t.Fatal("usage payload was nil")
	}
	if usage.InputTokens != 1200 || usage.OutputTokens != 300 || usage.ReasoningTokens != 40 {
		t.Fatalf("token totals = %#v", usage)
	}
	if usage.CacheReadTokens != 800 || usage.CacheWriteTokens != 100 {
		t.Fatalf("cache totals = %#v", usage)
	}
	if usage.CostUSD != 0.0125 {
		t.Fatalf("cost = %v", usage.CostUSD)
	}
}

func TestHandlerPreservesContextWhenSessionUsageArrives(t *testing.T) {
	handler, collected := newTestHandler()
	handler.usage.ContextMeasured = 34000
	handler.usage.ContextLimit = 100000
	handler.usage.ContextEstimated = true

	if err := handler.handle(opencodeclient.Event{
		Type: "session.usage.updated",
		Data: map[string]any{
			"sessionID": "session-1",
			"cost":      0.01,
			"tokens":    map[string]any{"input": 100, "output": 20},
		},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	usage := (*collected)[len(*collected)-1].Usage
	if usage.ContextMeasured != 34000 || usage.ContextLimit != 100000 || !usage.ContextEstimated {
		t.Fatalf("session totals dropped context = %#v", usage)
	}
}

func TestHandlerSumsStepUsageUntilSessionTotalsArrive(t *testing.T) {
	handler, collected := newTestHandler()

	step := func(input, output float64) opencodeclient.Event {
		return opencodeclient.Event{
			Type: "session.step.ended",
			Data: map[string]any{
				"sessionID": "session-1",
				"cost":      0.001,
				"tokens": map[string]any{
					"input":     input,
					"output":    output,
					"reasoning": 0,
					"cache":     map[string]any{"read": 0, "write": 0},
				},
			},
		}
	}

	for _, event := range []opencodeclient.Event{step(100, 20), step(150, 30)} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}

	usage := (*collected)[len(*collected)-1].Usage
	if usage.InputTokens != 250 || usage.OutputTokens != 50 {
		t.Fatalf("summed usage = %#v", usage)
	}

	// Session totals already include the steps. A later step must not be added
	// again or the footer would double count the same model call.
	if err := handler.handle(opencodeclient.Event{
		Type: "session.usage.updated",
		Data: map[string]any{
			"sessionID": "session-1",
			"cost":      0.5,
			"tokens": map[string]any{
				"input":     900,
				"output":    90,
				"reasoning": 0,
				"cache":     map[string]any{"read": 0, "write": 0},
			},
		},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if err := handler.handle(step(1000, 100)); err != nil {
		t.Fatalf("handle returned %v", err)
	}

	usage = (*collected)[len(*collected)-1].Usage
	if usage.InputTokens != 900 || usage.OutputTokens != 90 || usage.CostUSD != 0.5 {
		t.Fatalf("session totals were overwritten = %#v", usage)
	}
}

func TestHandlerReportsCompactionResult(t *testing.T) {
	handler, collected := newTestHandler()

	if err := handler.handle(opencodeclient.Event{
		Type: "session.compaction.ended",
		Data: map[string]any{"sessionID": "session-1", "reason": "auto", "text": "summary"},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if len(*collected) != 2 || (*collected)[0].Kind != tuiclient.Status {
		t.Fatalf("compaction status = %#v", *collected)
	}
	if !strings.Contains((*collected)[0].Text, "compacted") {
		t.Fatalf("compaction text = %q", (*collected)[0].Text)
	}
	if (*collected)[1].Kind != tuiclient.Usage {
		t.Fatalf("compaction usage refresh = %#v", (*collected)[1])
	}

	*collected = (*collected)[:0]
	if err := handler.handle(opencodeclient.Event{
		Type: "session.compaction.failed",
		Data: map[string]any{
			"sessionID": "session-1",
			"reason":    "auto",
			"error":     map[string]any{"type": "unknown", "message": "model unavailable"},
		},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if len(*collected) != 1 || !strings.Contains((*collected)[0].Text, "model unavailable") {
		t.Fatalf("compaction failure = %#v", *collected)
	}
}

func TestHandlerMapsQuestionFormAndReplies(t *testing.T) {
	paths := make(chan string, 1)
	bodies := make(chan string, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		paths <- r.URL.Path
		buf := make([]byte, 1024)
		n, _ := r.Body.Read(buf)
		bodies <- string(buf[:n])
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()

	api := opencodeclient.New(&opencodeServer.Handle{BaseURL: server.URL, Password: "secret"})
	questions := make(chan tuiclient.QuestionAnswer, 1)
	questions <- tuiclient.QuestionAnswer{
		ID:      "frm_1",
		Answers: [][]string{{"Next release"}, {"Docs file"}, {"Yes"}, {"42"}},
	}
	collected := make([]tuiclient.Event, 0, 2)
	handler := newHandler(
		context.Background(),
		api,
		"session-1",
		func(event tuiclient.Event) error {
			collected = append(collected, event)
			return nil
		},
		nil,
		questions,
	)

	err := handler.handle(opencodeclient.Event{
		Type: "form.created",
		Data: map[string]any{"form": map[string]any{
			"id":        "frm_1",
			"sessionID": "session-1",
			"title":     "Questions",
			"fields": []any{
				map[string]any{
					"key":         "q0",
					"type":        "multiselect",
					"title":       "Plan topic",
					"description": "What should the plan cover?",
					"custom":      true,
					"options": []any{
						map[string]any{"value": "release", "label": "Next release"},
					},
				},
				map[string]any{
					"key":         "q1",
					"type":        "string",
					"title":       "Deliverable",
					"description": "How should it be delivered?",
					"custom":      true,
					"options": []any{
						map[string]any{"value": "file", "label": "Docs file"},
					},
				},
				map[string]any{"key": "q2", "type": "boolean", "title": "Proceed?"},
				map[string]any{"key": "q3", "type": "integer", "title": "Count"},
			},
		}},
	})
	if err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if len(collected) != 1 || collected[0].Kind != tuiclient.QuestionAsked || collected[0].Question == nil {
		t.Fatalf("question event = %#v", collected)
	}
	question := collected[0].Question
	if question.ID != "frm_1" || len(question.Questions) != 4 {
		t.Fatalf("question request = %#v", question)
	}
	if question.Questions[0].Header != "Plan topic" || question.Questions[0].Question != "What should the plan cover?" {
		t.Fatalf("question prompt = %#v", question.Questions[0])
	}
	if path := <-paths; path != "/api/session/session-1/form/frm_1/reply" {
		t.Fatalf("form reply path = %q", path)
	}
	body := <-bodies
	for _, expected := range []string{`"q0":["release"]`, `"q1":"file"`, `"q2":true`, `"q3":42`} {
		if !strings.Contains(body, expected) {
			t.Fatalf("form reply body missing %s: %s", expected, body)
		}
	}
}

func TestHandlerIgnoresRawQuestionToolLifecycle(t *testing.T) {
	handler, collected := newTestHandler()

	for _, event := range []opencodeclient.Event{
		{Type: "session.tool.input.started", Data: map[string]any{"sessionID": "session-1", "id": "tool-q", "name": "question"}},
		{Type: "session.tool.called", Data: map[string]any{"sessionID": "session-1", "id": "tool-q", "input": map[string]any{"questions": []any{}}}},
		{Type: "session.tool.success", Data: map[string]any{"sessionID": "session-1", "id": "tool-q"}},
	} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}
	if len(*collected) != 0 {
		t.Fatalf("hidden tool leaked events %#v", *collected)
	}
}

func TestQuestionFromDataSupportsRequestIDAndCustomAnswers(t *testing.T) {
	custom := true
	request, ok := questionFromData(map[string]any{
		"requestID": "question-1",
		"sessionID": "session-1",
		"questions": []any{map[string]any{
			"header":   "Project type",
			"question": "Which project is this?",
			"custom":   custom,
			"options": []any{map[string]any{
				"label":       "Go",
				"description": "A Go service",
			}},
		}},
	})
	if !ok {
		t.Fatal("question payload was rejected")
	}
	if request.ID != "question-1" || request.SessionID != "session-1" {
		t.Fatalf("request identity = %#v", request)
	}
	if len(request.Questions) != 1 || !request.Questions[0].Custom {
		t.Fatalf("question details = %#v", request.Questions)
	}
	if request.Questions[0].Options[0].Label != "Go" {
		t.Fatalf("question option = %#v", request.Questions[0].Options)
	}
}

func TestHandlerReadsStatusObjectAndLegacyString(t *testing.T) {
	handler, collected := newTestHandler()

	for _, status := range []any{
		map[string]any{"type": "busy"},
		"busy",
	} {
		if err := handler.handle(opencodeclient.Event{
			Type: "session.status",
			Data: map[string]any{"sessionID": "session-1", "status": status},
		}); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}
	if len(*collected) != 2 || (*collected)[0].Text != "Working..." || (*collected)[1].Text != "Working..." {
		t.Fatalf("busy statuses = %#v", *collected)
	}

	if err := handler.handle(opencodeclient.Event{
		Type: "session.status",
		Data: map[string]any{
			"sessionID": "session-1",
			"status":    map[string]any{"type": "retry", "attempt": 1},
		},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if (*collected)[len(*collected)-1].Text != "Retrying..." {
		t.Fatalf("retry status = %#v", (*collected)[len(*collected)-1])
	}
}

func TestHandlerReportsStructuredExecutionError(t *testing.T) {
	handler, collected := newTestHandler()

	err := handler.handle(opencodeclient.Event{
		Type: "session.execution.failed",
		Data: map[string]any{
			"sessionID": "session-1",
			"error":     map[string]any{"type": "provider", "message": "provider unavailable"},
		},
	})
	if err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if len(*collected) != 1 || (*collected)[0].Kind != tuiclient.Error {
		t.Fatalf("error event = %#v", *collected)
	}
	if (*collected)[0].Text != "provider unavailable" {
		t.Fatalf("error text = %q", (*collected)[0].Text)
	}
	if !handler.done {
		t.Fatal("handler did not finish on execution failure")
	}
}

func TestHandlerKeepsRetryableStepFailureAlive(t *testing.T) {
	handler, collected := newTestHandler()

	err := handler.handle(opencodeclient.Event{
		Type: "session.step.failed",
		Data: map[string]any{
			"sessionID": "session-1",
			"error":     map[string]any{"type": "unknown", "message": "overloaded"},
			"cost":      0.01,
			"tokens":    map[string]any{"input": 100, "output": 20},
		},
	})
	if err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if len(*collected) != 2 || (*collected)[0].Kind != tuiclient.Status {
		t.Fatalf("step failure events = %#v", *collected)
	}
	if (*collected)[0].Text != "Step failed: overloaded" {
		t.Fatalf("step failure text = %q", (*collected)[0].Text)
	}
	if (*collected)[1].Kind != tuiclient.Usage || (*collected)[1].Usage == nil {
		t.Fatalf("step failure usage = %#v", (*collected)[1])
	}
	if handler.usage.InputTokens != 100 || handler.usage.OutputTokens != 20 || handler.usage.CostUSD != 0.01 {
		t.Fatalf("step failure counters = %#v", handler.usage)
	}
	if handler.done {
		t.Fatal("retryable step failure ended the run")
	}
}

func TestHandlerReadsStructuredToolFailure(t *testing.T) {
	handler, collected := newTestHandler()

	for _, event := range []opencodeclient.Event{
		{Type: "session.tool.input.started", Data: map[string]any{"sessionID": "session-1", "id": "tool-1", "name": "bash"}},
		{Type: "session.tool.called", Data: map[string]any{"sessionID": "session-1", "id": "tool-1", "input": map[string]any{"command": "pwd"}}},
		{Type: "session.tool.failed", Data: map[string]any{
			"sessionID": "session-1",
			"id":        "tool-1",
			"error":     map[string]any{"type": "permission", "message": "permission denied"},
		}},
	} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}

	result := (*collected)[len(*collected)-1]
	if result.Kind != tuiclient.ToolResult || result.OK || result.Result != "permission denied" {
		t.Fatalf("tool failure = %#v", result)
	}
}

func TestHandlerRoutesSubagentPermissionToChildSession(t *testing.T) {
	paths := make(chan string, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		paths <- r.URL.Path
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()

	api := opencodeclient.New(&opencodeServer.Handle{BaseURL: server.URL, Password: "secret"})
	decisions := make(chan tuiclient.Decision, 1)
	decisions <- tuiclient.Decision{ID: "child-tool", Approved: true}
	collected := make([]tuiclient.Event, 0, 4)
	handler := newHandler(
		context.Background(),
		api,
		"session-1",
		func(event tuiclient.Event) error {
			collected = append(collected, event)
			return nil
		},
		decisions,
		nil,
	)

	for _, event := range []opencodeclient.Event{
		{Type: "session.created", Data: map[string]any{"sessionID": "child-1", "parentID": "session-1"}},
		{Type: "session.tool.input.started", Data: map[string]any{"sessionID": "child-1", "id": "child-tool", "name": "bash"}},
		{Type: "permission.asked", Data: map[string]any{
			"id":        "perm-1",
			"sessionID": "child-1",
			"action":    "shell",
			"resources": []any{"ls -la"},
			"source":    map[string]any{"type": "tool", "id": "child-tool", "messageID": "msg-1"},
		}},
	} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}

	if len(collected) != 1 || collected[0].Kind != tuiclient.ApprovalRequest {
		t.Fatalf("approval event = %#v", collected)
	}
	if collected[0].ToolCallID != "child-tool" || collected[0].ToolName != "bash" {
		t.Fatalf("approval tool = %#v", collected[0])
	}
	if path := <-paths; path != "/api/session/child-1/permission/perm-1/reply" {
		t.Fatalf("permission reply path = %q", path)
	}
}

func TestHandlerRoutesSubagentQuestion(t *testing.T) {
	paths := make(chan string, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		paths <- r.URL.Path
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()

	api := opencodeclient.New(&opencodeServer.Handle{BaseURL: server.URL, Password: "secret"})
	questions := make(chan tuiclient.QuestionAnswer, 1)
	questions <- tuiclient.QuestionAnswer{ID: "question-1", Answers: [][]string{{"Go"}}}
	collected := make([]tuiclient.Event, 0, 4)
	handler := newHandler(
		context.Background(),
		api,
		"session-1",
		func(event tuiclient.Event) error {
			collected = append(collected, event)
			return nil
		},
		nil,
		questions,
	)

	for _, event := range []opencodeclient.Event{
		{Type: "session.created", Data: map[string]any{"sessionID": "child-1", "parentID": "session-1"}},
		{Type: "question.asked", Data: map[string]any{
			"requestID": "question-1",
			"sessionID": "child-1",
			"questions": []any{map[string]any{"question": "Which runtime?"}},
		}},
	} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}

	if len(collected) != 1 || collected[0].Kind != tuiclient.QuestionAsked || collected[0].Question == nil {
		t.Fatalf("question event = %#v", collected)
	}
	if collected[0].Question.ID != "question-1" || collected[0].Question.SessionID != "child-1" {
		t.Fatalf("question identity = %#v", collected[0].Question)
	}
	if path := <-paths; path != "/api/question/question-1/reply" {
		t.Fatalf("question reply path = %q", path)
	}
}

func TestHandlerWaitsForBackgroundSubagentWakeUp(t *testing.T) {
	var jobCalls atomic.Int32
	queries := make(chan string, 2)
	httpServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/experimental/job" {
			http.NotFound(w, r)
			return
		}
		queries <- r.URL.RawQuery
		w.Header().Set("Content-Type", "application/json")
		if jobCalls.Add(1) == 1 {
			_, _ = w.Write([]byte(`{"data":[{"id":"job-1","kind":"subagent","status":"running"}]}`))
			return
		}
		_, _ = w.Write([]byte(`{"data":[]}`))
	}))
	defer httpServer.Close()

	api := opencodeclient.New(&opencodeServer.Handle{BaseURL: httpServer.URL, Password: "secret"})
	collected := make([]tuiclient.Event, 0, 8)
	handler := newHandler(
		context.Background(),
		api,
		"session-1",
		func(event tuiclient.Event) error {
			collected = append(collected, event)
			return nil
		},
		nil,
		nil,
	)

	if err := handler.handle(opencodeclient.Event{
		Type: "session.execution.succeeded",
		Data: map[string]any{"sessionID": "session-1"},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if handler.done {
		t.Fatal("background job ended the run before waking the parent")
	}
	if len(collected) != 1 || collected[0].Kind != tuiclient.Status || collected[0].Text != "Waiting for background work..." {
		t.Fatalf("waiting status = %#v", collected)
	}
	query := <-queries
	if !strings.Contains(query, "sessionID=session-1") || !strings.Contains(query, "descendants=true") {
		t.Fatalf("job list query = %q", query)
	}

	for _, event := range []opencodeclient.Event{
		{
			Type: "session.synthetic",
			Data: map[string]any{
				"sessionID": "session-1",
				"text":      `<background-result kind="subagent" sessionID="child-1">done</background-result>`,
			},
		},
		{Type: "session.execution.started", Data: map[string]any{"sessionID": "session-1"}},
		{Type: "session.execution.succeeded", Data: map[string]any{"sessionID": "session-1"}},
	} {
		if err := handler.handle(event); err != nil {
			t.Fatalf("handle returned %v", err)
		}
	}
	if len(collected) != 4 {
		t.Fatalf("wake event count = %d, events = %#v", len(collected), collected)
	}
	if collected[1].Kind != tuiclient.Status || collected[1].Text != "Background subagent finished." {
		t.Fatalf("wake notice = %#v", collected[1])
	}
	if collected[2].Kind != tuiclient.Status || collected[2].Text != "Thinking..." {
		t.Fatalf("wake status = %#v", collected[2])
	}
	if collected[3].Kind != tuiclient.Done || !handler.done {
		t.Fatalf("terminal event = %#v, done = %v", collected[3], handler.done)
	}
	<-queries
}

func TestHandlerFinishesWhenBackgroundEndpointUnavailable(t *testing.T) {
	httpServer := httptest.NewServer(http.NotFoundHandler())
	defer httpServer.Close()

	api := opencodeclient.New(&opencodeServer.Handle{BaseURL: httpServer.URL, Password: "secret"})
	collected := make([]tuiclient.Event, 0, 2)
	handler := newHandler(
		context.Background(),
		api,
		"session-1",
		func(event tuiclient.Event) error {
			collected = append(collected, event)
			return nil
		},
		nil,
		nil,
	)
	if err := handler.handle(opencodeclient.Event{
		Type: "session.execution.succeeded",
		Data: map[string]any{"sessionID": "session-1"},
	}); err != nil {
		t.Fatalf("handle returned %v", err)
	}
	if !handler.done || len(collected) != 1 || collected[0].Kind != tuiclient.Done {
		t.Fatalf("legacy finish = %#v, done = %v", collected, handler.done)
	}
}

func TestAwaitQuestionSkipsStaleAnswers(t *testing.T) {
	answers := make(chan tuiclient.QuestionAnswer, 2)
	answers <- tuiclient.QuestionAnswer{ID: "stale", Answers: [][]string{{"Old"}}}
	answers <- tuiclient.QuestionAnswer{ID: "current", Answers: [][]string{{"New"}}}

	answer, ok := awaitQuestion(context.Background(), answers, "current")
	if !ok {
		t.Fatal("awaitQuestion stopped on the stale answer")
	}
	if answer.ID != "current" || len(answer.Answers) != 1 || answer.Answers[0][0] != "New" {
		t.Fatalf("awaitQuestion answer = %#v", answer)
	}
}

func TestResolveSessionOnlyRecreatesOnNotFound(t *testing.T) {
	for _, testCase := range []struct {
		name       string
		status     int
		wantError  bool
		wantNew    bool
		wantCreate bool
	}{
		{name: "transient error", status: http.StatusServiceUnavailable, wantError: true},
		{name: "missing session", status: http.StatusNotFound, wantNew: true, wantCreate: true},
	} {
		t.Run(testCase.name, func(t *testing.T) {
			var createCalled atomic.Bool
			server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
				switch {
				case request.Method == http.MethodPost && request.URL.Path == "/api/session/session-1/model":
					writer.WriteHeader(testCase.status)
				case request.Method == http.MethodPost && request.URL.Path == "/api/session":
					createCalled.Store(true)
					_, _ = writer.Write([]byte(`{"data":{"id":"new-session"}}`))
				default:
					http.NotFound(writer, request)
				}
			}))
			defer server.Close()

			api := opencodeclient.New(&opencodeServer.Handle{BaseURL: server.URL, Password: "secret"})
			sessionID, isNew, err := resolveSession(
				context.Background(),
				api,
				tuiclient.Request{
					Prompt:           "continue",
					FolderPath:       t.TempDir(),
					BackendSessionID: "session-1",
				},
				opencodeclient.SessionModel{ProviderID: "provider", ID: "model"},
			)
			if testCase.wantError {
				if err == nil {
					t.Fatalf("transient SetModel failure was treated as a missing session: %q", sessionID)
				}
				if createCalled.Load() {
					t.Fatal("transient SetModel failure created a replacement session")
				}
				return
			}
			if err != nil {
				t.Fatalf("resolveSession returned %v", err)
			}
			if isNew != testCase.wantNew || sessionID != "new-session" {
				t.Fatalf("resolveSession = (%q, %t)", sessionID, isNew)
			}
			if createCalled.Load() != testCase.wantCreate {
				t.Fatalf("create called = %t", createCalled.Load())
			}
		})
	}
}

func TestRegisterAxonToolsFailsWhenConnectFails(t *testing.T) {
	var addCalled, connectCalled atomic.Bool
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		switch {
		case request.Method == http.MethodPut && request.URL.Path == "/api/experimental/mcp/axon":
			addCalled.Store(true)
			writer.WriteHeader(http.StatusNoContent)
		case request.Method == http.MethodPost && request.URL.Path == "/api/experimental/mcp/axon/connect":
			connectCalled.Store(true)
			http.Error(writer, "bridge unreachable", http.StatusInternalServerError)
		default:
			http.NotFound(writer, request)
		}
	}))
	defer server.Close()

	api := opencodeclient.New(&opencodeServer.Handle{BaseURL: server.URL, Password: "secret"})
	_, err := registerAxonTools(
		context.Background(),
		api,
		tuiclient.Request{FolderPath: t.TempDir()},
		func(tuiclient.Event) error { return nil },
	)
	if err == nil {
		t.Fatal("ConnectMCPServer failure was ignored")
	}
	if !addCalled.Load() || !connectCalled.Load() {
		t.Fatalf("MCP requests add=%t connect=%t", addCalled.Load(), connectCalled.Load())
	}
	if !strings.Contains(err.Error(), "bridge unreachable") {
		t.Fatalf("connect error lost server detail: %v", err)
	}
}
