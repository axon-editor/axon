// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package client

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestEventsDoesNotInheritRESTRequestTimeout(t *testing.T) {
	const restTimeout = 20 * time.Millisecond
	const eventDelay = 60 * time.Millisecond

	server := httptest.NewServer(http.HandlerFunc(func(
		writer http.ResponseWriter,
		request *http.Request,
	) {
		if request.URL.Path != "/api/event" {
			http.NotFound(writer, request)
			return
		}
		writer.Header().Set("Content-Type", "text/event-stream")
		writer.WriteHeader(http.StatusOK)
		controller := http.NewResponseController(writer)
		if err := controller.Flush(); err != nil {
			return
		}

		select {
		case <-request.Context().Done():
			return
		case <-time.After(eventDelay):
		}
		_, _ = fmt.Fprint(writer, "data: {\"type\":\"server.connected\"}\n\n")
		_ = controller.Flush()
	}))
	defer server.Close()

	instance := &Client{
		baseURL: server.URL,
		http:    &http.Client{Timeout: restTimeout},
		// New configures this client without a total timeout. Keep that
		// contract explicit here while the test uses a short REST timeout.
		streamHTTP: &http.Client{},
	}

	body, err := instance.Events(context.Background())
	if err != nil {
		t.Fatalf("open event stream: %v", err)
	}
	defer body.Close()

	raw, err := io.ReadAll(body)
	if err != nil {
		t.Fatalf("read event stream beyond REST timeout: %v", err)
	}
	if string(raw) != "data: {\"type\":\"server.connected\"}\n\n" {
		t.Fatalf("event stream body = %q", raw)
	}
}

func TestContextUsageDecodesWindowAndPromptSource(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(
		writer http.ResponseWriter,
		request *http.Request,
	) {
		if request.URL.Path != "/api/experimental/session/session-1/context/usage" {
			http.NotFound(writer, request)
			return
		}
		writer.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprint(writer, `{"data":{
			"sessionID":"session-1",
			"estimatedTotal":8000,
			"window":{"measured":33000,"limit":100000,"compactionTrigger":85000},
			"prompt":{"source":"estimated"}
		}}`)
	}))
	defer server.Close()

	instance := &Client{baseURL: server.URL, http: server.Client()}
	usage, err := instance.ContextUsage(context.Background(), "session-1")
	if err != nil {
		t.Fatalf("context usage: %v", err)
	}
	if usage.Window.Measured != 33000 || usage.Window.Limit != 100000 {
		t.Fatalf("window = %#v", usage.Window)
	}
	if usage.Prompt.Source != "estimated" || usage.EstimatedTotal != 8000 {
		t.Fatalf("prompt = %#v total %d", usage.Prompt, usage.EstimatedTotal)
	}
}
