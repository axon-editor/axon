// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package client

// These types mirror only the OpenCode v2 fields the CLI consumes. Importing
// the provider's full schema would make the terminal brittle to every internal
// rename, while unknown fields can be ignored without losing behavior.
type Model struct {
	ID           string `json:"id"`
	ModelID      string `json:"modelID"`
	ProviderID   string `json:"providerID"`
	Type         string `json:"type"`
	Name         string `json:"name"`
	Status       string `json:"status"`
	Enabled      *bool  `json:"enabled"`
	Description  string `json:"description"`
	Capabilities struct {
		Tools bool `json:"tools"`
	} `json:"capabilities"`
}

type ModelResponse struct {
	Data []Model `json:"data"`
}

type Provider struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type ProviderResponse struct {
	Data []Provider `json:"data"`
}

type SessionModel struct {
	ProviderID string `json:"providerID"`
	ID         string `json:"id"`
}

type Session struct {
	ID string `json:"id"`
}

type SessionResponse struct {
	Data Session `json:"data"`
}

type PermissionSource struct {
	Type      string `json:"type"`
	MessageID string `json:"messageID"`
	ID        string `json:"id"`
}

// PermissionRequest is the wire shape behind an approval card. Source points
// back at the tool call so a request can update the same card that will later
// report success or failure.
type PermissionRequest struct {
	ID        string           `json:"id"`
	SessionID string           `json:"sessionID"`
	Action    string           `json:"action"`
	Resources []string         `json:"resources"`
	Source    PermissionSource `json:"source"`
	Message   string           `json:"message"`
}

type QuestionOption struct {
	Label       string `json:"label"`
	Description string `json:"description"`
}

type QuestionPrompt struct {
	Header   string           `json:"header"`
	Question string           `json:"question"`
	Options  []QuestionOption `json:"options"`
	Multiple bool             `json:"multiple"`
	Custom   *bool            `json:"custom"`
}

type QuestionRequest struct {
	RequestID string           `json:"requestID"`
	ID        string           `json:"id"`
	SessionID string           `json:"sessionID"`
	Questions []QuestionPrompt `json:"questions"`
}

type FormOption struct {
	Value       string `json:"value"`
	Label       string `json:"label"`
	Description string `json:"description"`
}

type FormField struct {
	Key         string       `json:"key"`
	Type        string       `json:"type"`
	Title       string       `json:"title"`
	Description string       `json:"description"`
	Custom      *bool        `json:"custom"`
	Options     []FormOption `json:"options"`
}

type FormInfo struct {
	ID        string      `json:"id"`
	SessionID string      `json:"sessionID"`
	Title     string      `json:"title"`
	Fields    []FormField `json:"fields"`
}

type MCPRemoteConfig struct {
	Type     string            `json:"type"`
	URL      string            `json:"url"`
	Headers  map[string]string `json:"headers,omitempty"`
	Protocol string            `json:"protocol,omitempty"`
	Timeout  map[string]int    `json:"timeout,omitempty"`
}

type Event struct {
	Type string         `json:"type"`
	Data map[string]any `json:"data"`
}

// BackgroundJob is the subset of Job.Info needed to know whether a turn can
// finish or must stay subscribed for a background wake-up.
type BackgroundJob struct {
	ID     string `json:"id"`
	Kind   string `json:"kind"`
	Status string `json:"status"`
}

type BackgroundJobResponse struct {
	Data []BackgroundJob `json:"data"`
}

// ContextUsageResponse wraps the experimental context-usage endpoint. Only the
// fields the CLI shows are mirrored here; the provider sends per-bucket detail
// that would be stale by the time the footer paints it.
type ContextUsageResponse struct {
	Data ContextUsage `json:"data"`
}

type ContextUsage struct {
	EstimatedTotal  int64 `json:"estimatedTotal"`
	Compacted       bool  `json:"compacted"`
	CompactionCount int64 `json:"compactionCount"`
	Window          struct {
		Measured          int64 `json:"measured"`
		Limit             int64 `json:"limit"`
		CompactionTrigger int64 `json:"compactionTrigger"`
	} `json:"window"`
	Prompt struct {
		Source string `json:"source"`
	} `json:"prompt"`
}
