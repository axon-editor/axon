// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package run

import (
	"context"
	"strings"
	"testing"

	opencodeclient "github.com/GordenArcher/axon-core/internal/agentcli/opencode/client"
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
