// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package client

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/opencode/server"
)

const (
	requestTimeout      = 60 * time.Second
	contextUsageTimeout = 2 * time.Second
	errorBodyLimit      = 4096
)

// Client is the narrow HTTP surface the CLI needs. Keeping it separate from the
// server lifecycle means a test can point a client at a fake server without
// spawning OpenCode.
type Client struct {
	baseURL       string
	authorization string
	http          *http.Client
	streamHTTP    *http.Client
}

// New binds a client to one managed server. The password is captured here so
// callers cannot accidentally mix a handle from one workspace with another.
func New(handle *server.Handle) *Client {
	transport := http.DefaultTransport
	return &Client{
		baseURL:       handle.BaseURL,
		authorization: handle.Authorization(),
		http:          &http.Client{Timeout: requestTimeout, Transport: transport},
		// The SSE event connection stays open for the entire model turn. Giving
		// it the REST timeout cancels otherwise healthy generations after one
		// minute; the request context remains the explicit cancellation path.
		streamHTTP: &http.Client{Transport: transport},
	}
}

// HTTPError preserves the response status for callers that must distinguish a
// deleted resource from a transient outage. The formatted message stays the
// same because OpenCode's detail body is what users need to fix most failures.
type HTTPError struct {
	Method     string
	Path       string
	StatusCode int
	Detail     string
}

func (e *HTTPError) Error() string {
	return fmt.Sprintf(
		"OpenCode %s %s returned %d: %s",
		e.Method,
		e.Path,
		e.StatusCode,
		e.Detail,
	)
}

// IsNotFound reports whether err came from an HTTP 404. Callers should only
// discard a saved provider id on a confirmed not-found response.
func IsNotFound(err error) bool {
	var httpError *HTTPError
	return errors.As(err, &httpError) && httpError.StatusCode == http.StatusNotFound
}

// request returns the response body as an error detail on failure. OpenCode
// often explains the real problem there, and dropping it leaves the TUI with a
// bare status code that cannot tell the user what to fix.
func (c *Client) request(
	ctx context.Context,
	method string,
	path string,
	body any,
	output any,
) error {
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(encoded)
	}
	request, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reader)
	if err != nil {
		return err
	}
	request.Header.Set("Authorization", c.authorization)
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := c.http.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		detail, _ := io.ReadAll(io.LimitReader(response.Body, errorBodyLimit))
		return &HTTPError{
			Method:     method,
			Path:       path,
			StatusCode: response.StatusCode,
			Detail:     strings.TrimSpace(string(detail)),
		}
	}
	if output == nil || response.StatusCode == http.StatusNoContent {
		return nil
	}
	return json.NewDecoder(response.Body).Decode(output)
}

// Models returns the catalog entries the picker can offer. Filtering by type
// and deprecation happens in the catalog loader so this layer stays a mirror of
// the provider response.
func (c *Client) Models(ctx context.Context) ([]Model, error) {
	var response ModelResponse
	if err := c.request(ctx, http.MethodGet, "/api/model", nil, &response); err != nil {
		return nil, err
	}
	return response.Data, nil
}

// Providers supplies the display names the picker groups on. Falling back to
// the provider id is safe but produces headings like "opencode-go", which is a
// worse catalog than the user sees in the sidebar.
func (c *Client) Providers(ctx context.Context) ([]Provider, error) {
	var response ProviderResponse
	if err := c.request(ctx, http.MethodGet, "/api/provider", nil, &response); err != nil {
		return nil, err
	}
	return response.Data, nil
}

// CreateSession starts a server-side conversation. The directory travels with
// the session because OpenCode scopes file tools to the workspace it was told
// about, not to the CLI's process working directory.
func (c *Client) CreateSession(
	ctx context.Context,
	directory string,
	model SessionModel,
	title string,
) (Session, error) {
	var response SessionResponse
	err := c.request(ctx, http.MethodPost, "/api/session", map[string]any{
		"title":    title,
		"model":    model,
		"location": map[string]string{"directory": directory},
	}, &response)
	return response.Data, err
}

// SetModel switches an existing session when the user picks a different model
// for the same conversation. Recreating the session would lose its history.
func (c *Client) SetModel(
	ctx context.Context,
	sessionID string,
	model SessionModel,
) error {
	return c.request(
		ctx,
		http.MethodPost,
		"/api/session/"+sessionID+"/model",
		map[string]any{"model": model},
		nil,
	)
}

// Prompt submits the turn. OpenCode streams everything else over the event
// bus, so the response body here carries no transcript text.
func (c *Client) Prompt(ctx context.Context, sessionID, text string) error {
	return c.request(
		ctx,
		http.MethodPost,
		"/api/session/"+sessionID+"/prompt",
		map[string]string{"text": text},
		nil,
	)
}

// AddMCPServer registers a remote MCP endpoint on the managed server. The
// location query scopes it to the workspace directory OpenCode is serving so
// the tool catalog follows the active project.
func (c *Client) AddMCPServer(
	ctx context.Context,
	name string,
	config MCPRemoteConfig,
	directory string,
) error {
	query := url.Values{"location[directory]": {directory}}.Encode()
	return c.request(
		ctx,
		http.MethodPut,
		"/api/experimental/mcp/"+url.PathEscape(name)+"?"+query,
		map[string]any{"config": config},
		nil,
	)
}

// ConnectMCPServer completes the handshake for a registered MCP server before
// the first prompt needs its tools.
func (c *Client) ConnectMCPServer(
	ctx context.Context,
	name string,
	directory string,
) error {
	query := url.Values{"location[directory]": {directory}}.Encode()
	return c.request(
		ctx,
		http.MethodPost,
		"/api/experimental/mcp/"+url.PathEscape(name)+"/connect?"+query,
		nil,
		nil,
	)
}

// Interrupt asks the provider to stop the turn. The CLI also cancels its local
// context, but the server keeps working unless it receives this call.
func (c *Client) Interrupt(ctx context.Context, sessionID string) error {
	return c.request(
		ctx,
		http.MethodPost,
		"/api/session/"+sessionID+"/interrupt",
		nil,
		nil,
	)
}

// ReplyPermission maps the CLI decision onto OpenCode's vocabulary. "always"
// is only sent when the user chose the session-wide allow option, because that
// decision survives the current turn on the provider side too.
func (c *Client) ReplyPermission(
	ctx context.Context,
	sessionID string,
	requestID string,
	decision string,
	message string,
) error {
	body := map[string]string{"decision": decision}
	if message != "" {
		body["message"] = message
	}
	return c.request(
		ctx,
		http.MethodPost,
		"/api/session/"+sessionID+"/permission/"+requestID+"/reply",
		body,
		nil,
	)
}

// ReplyQuestion completes the provider's blocked question request. OpenCode
// expects one answer array per prompt, even when the user selected only one
// option, so the TUI keeps that nesting intact instead of flattening it.
func (c *Client) ReplyQuestion(
	ctx context.Context,
	requestID string,
	answers [][]string,
) error {
	return c.request(
		ctx,
		http.MethodPost,
		"/api/question/"+requestID+"/reply",
		map[string]any{"answers": answers},
		nil,
	)
}

// RejectQuestion releases a question the user skipped. Leaving it pending
// would keep the OpenCode session busy forever and make the next prompt look
// broken even though the user intentionally cancelled this one.
func (c *Client) RejectQuestion(ctx context.Context, requestID string) error {
	return c.request(
		ctx,
		http.MethodPost,
		"/api/question/"+requestID+"/reject",
		map[string]any{},
		nil,
	)
}

// ReplyForm answers a v2 question form. The answer keys are the raw form field
// keys so the provider can map each multi-select or text value back to its
// question.
func (c *Client) ReplyForm(
	ctx context.Context,
	sessionID string,
	formID string,
	answer map[string]any,
) error {
	return c.request(
		ctx,
		http.MethodPost,
		"/api/session/"+url.PathEscape(sessionID)+"/form/"+url.PathEscape(formID)+"/reply",
		map[string]any{"answer": answer},
		nil,
	)
}

// CancelForm releases a pending v2 question form when the user skips it.
func (c *Client) CancelForm(
	ctx context.Context,
	sessionID string,
	formID string,
	message string,
) error {
	path := "/api/session/" + url.PathEscape(sessionID) + "/form/" + url.PathEscape(formID)
	if message != "" {
		path += "?" + url.Values{"message": {message}}.Encode()
	}
	return c.request(ctx, http.MethodDelete, path, nil, nil)
}

// ContextUsage returns OpenCode's best available context-window estimate. The
// endpoint is experimental, so a missing route on an older managed server is a
// display gap rather than a failed turn; callers keep the last known values.
func (c *Client) ContextUsage(
	ctx context.Context,
	sessionID string,
) (ContextUsage, error) {
	requestContext, cancel := context.WithTimeout(ctx, contextUsageTimeout)
	defer cancel()

	var response ContextUsageResponse
	err := c.request(
		requestContext,
		http.MethodGet,
		"/api/experimental/session/"+url.PathEscape(sessionID)+"/context/usage",
		nil,
		&response,
	)
	return response.Data, err
}

// BackgroundJobs lists running and unconsumed background work for a session
// and its nested subagent sessions. The endpoint is experimental, so callers
// treat an error as "no background support" and finish normally.
func (c *Client) BackgroundJobs(
	ctx context.Context,
	sessionID string,
) ([]BackgroundJob, error) {
	query := url.Values{
		"sessionID":   {sessionID},
		"descendants": {"true"},
	}
	var response BackgroundJobResponse
	err := c.request(
		ctx,
		http.MethodGet,
		"/api/experimental/job?"+query.Encode(),
		nil,
		&response,
	)
	return response.Data, err
}

// Events opens the long-lived SSE stream. The caller owns the response body.
func (c *Client) Events(ctx context.Context) (io.ReadCloser, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+"/api/event", nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("Authorization", c.authorization)
	request.Header.Set("Accept", "text/event-stream")
	response, err := c.streamHTTP.Do(request)
	if err != nil {
		return nil, err
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		detail, _ := io.ReadAll(io.LimitReader(response.Body, errorBodyLimit))
		_ = response.Body.Close()
		return nil, fmt.Errorf(
			"OpenCode event stream returned %d: %s",
			response.StatusCode,
			strings.TrimSpace(string(detail)),
		)
	}
	return response.Body, nil
}
