// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package bridge

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/planning"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
	clitools "github.com/GordenArcher/axon-core/internal/agentcli/tui/client/tools"
	"github.com/google/uuid"
)

// Context carries the per-turn CLI state the MCP bridge needs to execute a
// tool safely. OpenCode calls into the bridge over HTTP, so the active context
// is swapped at the start of each run and cleared when that run finishes.
type Context struct {
	RunContext     context.Context
	FolderPath     string
	Emit           func(client.Event) error
	Decisions      <-chan client.Decision
	CommandAllowed func(string) bool
	AllowCommand   func(string)
}

// ToolDefinition is the MCP-facing view of one CLI-owned tool.
type ToolDefinition struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

// Definitions publishes the CLI's local mutating tools, which OpenCode does not
// know about on its own. Workspace reads stay on OpenCode's native tools.
func Definitions() []ToolDefinition {
	local := clitools.LocalDefinitions()
	result := make([]ToolDefinition, 0, len(local)+11)
	for _, definition := range local {
		result = append(result, ToolDefinition{
			Name:        definition.Function.Name,
			Description: definition.Function.Description,
			InputSchema: definition.Function.Parameters,
		})
	}
	for _, definition := range planning.Definitions() {
		result = append(result, ToolDefinition{
			Name:        definition.Name,
			Description: definition.Description,
			InputSchema: definition.InputSchema,
		})
	}
	return result
}

func awaitDecision(
	ctx context.Context,
	decisions <-chan client.Decision,
	callID string,
) (client.Decision, bool) {
	if decisions == nil {
		return client.Decision{}, false
	}
	for {
		select {
		case decision, ok := <-decisions:
			if !ok {
				return client.Decision{}, false
			}
			if decision.ID != callID {
				continue
			}
			return decision, true
		case <-ctx.Done():
			return client.Decision{}, false
		}
	}
}

// Call executes one CLI tool call with the same approval cards and result
// events as the native terminal agent loop.
func Call(active *Context, name string, args map[string]any) (string, bool) {
	if active == nil || active.RunContext == nil {
		return "Axon CLI tools are not attached to an active turn.", true
	}
	arguments, err := json.Marshal(args)
	if err != nil {
		return "Invalid tool arguments.", true
	}
	callID := uuid.NewString()
	approval := ""
	if planning.IsTool(name) {
		if planning.IsWriteTool(name) {
			summary := planning.WriteSummary(name, args)
			details := string(arguments)
			if err := active.Emit(client.Event{
				Kind:         client.ApprovalRequest,
				ToolCallID:   callID,
				ToolName:     name,
				Arguments:    string(arguments),
				Summary:      summary,
				Details:      details,
				AllowSession: false,
			}); err != nil {
				return err.Error(), true
			}
			decision, ok := awaitDecision(active.RunContext, active.Decisions, callID)
			if !ok || !decision.Approved {
				if active.RunContext.Err() != nil {
					return "Cancelled.", true
				}
				message := "The user declined to run " + name + "."
				_ = active.Emit(client.Event{
					Kind:       client.ToolResult,
					ToolCallID: callID,
					ToolName:   name,
					Result:     message,
					OK:         false,
					Approval:   "denied",
				})
				return message, true
			}
			approval = "once"
		}
		if err := active.Emit(client.Event{
			Kind:       client.ToolStart,
			ToolCallID: callID,
			ToolName:   name,
			Arguments:  string(arguments),
			Approval:   approval,
		}); err != nil {
			return err.Error(), true
		}
		started := time.Now()
		text, isError := planning.Call(active.FolderPath, name, args)
		_ = active.Emit(client.Event{
			Kind:       client.ToolResult,
			ToolCallID: callID,
			ToolName:   name,
			Result:     text,
			OK:         !isError,
			DurationMS: time.Since(started).Milliseconds(),
			Approval:   approval,
		})
		return text, isError
	}
	if clitools.NeedsApproval(name) {
		summary, details, allowSession := clitools.ApprovalDetails(name, arguments)
		if name == clitools.RunCommandTool &&
			active.CommandAllowed != nil &&
			active.CommandAllowed(summary) {
			approval = "session"
		} else {
			if err := active.Emit(client.Event{
				Kind:         client.ApprovalRequest,
				ToolCallID:   callID,
				ToolName:     name,
				Arguments:    string(arguments),
				Summary:      summary,
				Details:      details,
				AllowSession: allowSession,
			}); err != nil {
				return err.Error(), true
			}
			decision, ok := awaitDecision(active.RunContext, active.Decisions, callID)
			if !ok || !decision.Approved {
				if active.RunContext.Err() != nil {
					return "Cancelled.", true
				}
				message := "The user declined to run " + name + "."
				_ = active.Emit(client.Event{
					Kind:       client.ToolResult,
					ToolCallID: callID,
					ToolName:   name,
					Result:     message,
					OK:         false,
					Approval:   "denied",
				})
				return message, true
			}
			approval = "once"
			if decision.AllowSession && allowSession {
				approval = "session"
				if active.AllowCommand != nil {
					active.AllowCommand(summary)
				}
			}
		}
	}

	if err := active.Emit(client.Event{
		Kind:       client.ToolStart,
		ToolCallID: callID,
		ToolName:   name,
		Arguments:  string(arguments),
		Approval:   approval,
	}); err != nil {
		return err.Error(), true
	}
	started := time.Now()
	result := clitools.Execute(
		active.RunContext,
		"",
		active.FolderPath,
		name,
		arguments,
	)
	if active.RunContext.Err() != nil {
		return active.RunContext.Err().Error(), true
	}
	_ = active.Emit(client.Event{
		Kind:       client.ToolResult,
		ToolCallID: callID,
		ToolName:   name,
		Result:     result.Content,
		OK:         result.OK,
		DurationMS: time.Since(started).Milliseconds(),
		Approval:   approval,
	})
	if strings.TrimSpace(result.Content) == "" {
		return "Tool completed.", !result.OK
	}
	return result.Content, !result.OK
}
