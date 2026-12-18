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
