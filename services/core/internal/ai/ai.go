// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

// Package ai owns Axon's local model bridge.
//
// The desktop shell and renderer should not know whether Axon models are backed
// by an Ollama-compatible runtime today or another local runtime tomorrow. This
// package keeps that boundary in axon-core: callers send editor intent and
// project context, and core turns it into a streaming model request.
package ai

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

// maxProjectToolRounds matches the desktop agent loop's ceiling. The core's
// chat stream also runs a planning loop for CLI and fallback requests, and a
// four-round cap there caused the same "please explore the folder" ending that
// the desktop loop fixed.
const maxProjectToolRounds = 12

type Diagnostic struct {
	Path     string `json:"path"`
	Message  string `json:"message"`
	Line     int    `json:"line"`
	Column   int    `json:"column"`
	Severity string `json:"severity"`
	Source   any    `json:"source"`
}

type GitChange struct {
	Path          string `json:"path"`
	IndexState    string `json:"indexState"`
	WorktreeState string `json:"worktreeState"`
	Staged        bool   `json:"staged"`
	Unstaged      bool   `json:"unstaged"`
}

type ContextFile struct {
	Path       string `json:"path"`
	Content    string `json:"content"`
	LanguageID string `json:"languageId"`
	Active     bool   `json:"active"`
}

type ConversationMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type UIState struct {
	SidebarCollapsed bool     `json:"sidebarCollapsed"`
	AgentSidebarOpen bool     `json:"agentSidebarOpen"`
	TerminalOpen     bool     `json:"terminalOpen"`
	BottomPanelOpen  bool     `json:"bottomPanelOpen"`
	BottomPanelTab   *string  `json:"bottomPanelTab"`
	ZenMode          bool     `json:"zenMode"`
	ActiveFilePath   *string  `json:"activeFilePath"`
	OpenFilePaths    []string `json:"openFilePaths"`
}

type WorkspaceContext struct {
	Root             string   `json:"root"`
	IndexedFileCount int      `json:"indexedFileCount"`
	FolderCount      int      `json:"folderCount"`
	IndexTruncated   bool     `json:"indexTruncated"`
	IsGitRepository  bool     `json:"isGitRepository"`
	GitBranch        *string  `json:"gitBranch"`
	GitChangeCount   int      `json:"gitChangeCount"`
	DiagnosticsCount int      `json:"diagnosticsCount"`
	OpenFilePaths    []string `json:"openFilePaths"`
}

type ChatRequest struct {
	Action         string                `json:"action"`
	Prompt         string                `json:"prompt"`
	FolderPath     *string               `json:"folderPath"`
	ActiveFilePath *string               `json:"activeFilePath"`
	Files          []ContextFile         `json:"files"`
	Diagnostics    []Diagnostic          `json:"diagnostics"`
	GitChanges     []GitChange           `json:"gitChanges"`
	Conversation   []ConversationMessage `json:"conversation"`
	ProjectContext *ProjectContext       `json:"projectContext"`
	GitDiff        string                `json:"gitDiff"`
	Model          string                `json:"model"`
	// UIState lets the editor describe what is currently on screen so UI tool
	// calls are grounded in the real workbench instead of the model guessing.
	UIState          *UIState          `json:"uiState,omitempty"`
	WorkspaceContext *WorkspaceContext `json:"workspaceContext,omitempty"`
	// Messages lets the editor own the agent tool loop by sending the full
	// conversation it has accumulated so far. When it is empty, axon-core builds
	// the prompt itself so the CLI and simpler callers keep their behavior.
	Messages []ModelMessage          `json:"messages,omitempty"`
	Tools    []ProjectToolDefinition `json:"tools,omitempty"`
	// History is prior tool-aware turns for callers that still want core to
	// build the system prompt and project context. Messages is used once the
	// caller owns the full conversation; History is only consumed when Messages
	// is empty.
	History []ModelMessage `json:"history,omitempty"`
}

type StreamEvent struct {
	Type      string          `json:"type"`
	Delta     string          `json:"delta,omitempty"`
	Thought   string          `json:"thought,omitempty"`
	Status    string          `json:"status,omitempty"`
	Error     string          `json:"error,omitempty"`
	Done      bool            `json:"done,omitempty"`
	ToolCalls []ModelToolCall `json:"tool_calls,omitempty"`
	// Tool lifecycle events let a caller render the agent's work while it runs.
	// The CLI owns no tool loop of its own, so without these fields a terminal
	// can only show a generic status line while core reads the workspace.
	ToolCallID string          `json:"tool_call_id,omitempty"`
	ToolName   string          `json:"tool_name,omitempty"`
	Arguments  json.RawMessage `json:"arguments,omitempty"`
	Result     string          `json:"result,omitempty"`
	OK         bool            `json:"ok,omitempty"`
	DurationMS int64           `json:"duration_ms,omitempty"`
	// Messages is only sent when core built the prompt itself. The editor owns
	// the tool loop and needs those built messages for the next planning round,
	// but it already has them when it supplied Messages on the request.
	Messages []ModelMessage `json:"messages,omitempty"`
}

type ErrorDetail struct {
	Field   string `json:"field,omitempty"`
	Code    string `json:"code,omitempty"`
	Message string `json:"message"`
}

type UserError struct {
	Field   string
	Code    string
	Message string
}

func (err UserError) Error() string {
	return err.Message
}

type ModelInfo struct {
	ID            string `json:"id"`
	Label         string `json:"label"`
	Description   string `json:"description,omitempty"`
	ProviderLabel string `json:"providerLabel"`
	Available     bool   `json:"available"`
	// Backend, ProviderID, and ModelID let callers route a model to the
	// provider that owns it. Axon's local models leave them empty; OpenCode
	// models carry the provider/model pair the OpenCode API expects.
	Backend    string `json:"backend,omitempty"`
	ProviderID string `json:"providerID,omitempty"`
	ModelID    string `json:"modelID,omitempty"`
	// Memory footprint and host compatibility let every surface (settings,
	// sidebar, agent runtime) agree on which models this machine can run.
	MinMemoryGB         int    `json:"minMemoryGB"`
	RecommendedMemoryGB int    `json:"recommendedMemoryGB"`
	Compatibility       string `json:"compatibility"`
}

// Model compatibility levels reported to the editor. "great" runs comfortably,
// "ok" runs but sits close to the memory ceiling, and "unsupported" should not
// be offered on the host by default.
const (
	ModelCompatibilityGreat       = "great"
	ModelCompatibilityOK          = "ok"
	ModelCompatibilityUnsupported = "unsupported"
)

type catalogModel struct {
	ID          string
	Label       string
	Description string
	RuntimeName string
	// MinMemoryGB is the smallest host memory that can load the model without
	// swapping, and RecommendedMemoryGB leaves headroom for the OS, the editor,
	// and a long context.
	MinMemoryGB         int
	RecommendedMemoryGB int
}

// modelCatalog is ordered from the smallest footprint to the largest so the UI
// can show lighter, always-runnable models first and so the default model falls
// back to the lightest entry when nothing fits.
var modelCatalog = []catalogModel{
	{
		ID:                  "axon-code-fast",
		Label:               "Axon Code Fast",
		Description:         "Fastest coding model for quick questions and small edits.",
		RuntimeName:         "qwen2.5-coder:3b",
		MinMemoryGB:         8,
		RecommendedMemoryGB: 8,
	},
	{
		ID:                  "axon-micro",
		Label:               "Axon Micro",
		Description:         "Tiny tool-capable model for low-memory machines and quick answers.",
		RuntimeName:         "qwen3:4b",
		MinMemoryGB:         8,
		RecommendedMemoryGB: 8,
	},
	{
		ID:                  "axon-code",
		Label:               "Axon Code",
		Description:         "Balanced local coding model for everyday editing, fixes, and explanations.",
		RuntimeName:         "qwen2.5-coder:7b",
		MinMemoryGB:         12,
		RecommendedMemoryGB: 16,
	},
	{
		ID:                  "axon-reason",
		Label:               "Axon Reason",
		Description:         "Reasoning-focused local model for harder debugging and planning.",
		RuntimeName:         "deepseek-r1:8b",
		MinMemoryGB:         12,
		RecommendedMemoryGB: 16,
	},
	{
		ID:                  "axon-compact",
		Label:               "Axon Compact",
		Description:         "Compact tool-capable assistant for chat and agent actions on modest machines.",
		RuntimeName:         "qwen3:8b",
		MinMemoryGB:         12,
		RecommendedMemoryGB: 12,
	},
	{
		ID:                  "axon-general",
		Label:               "Axon General",
		Description:         "General assistant with tool calling and vision for everyday work.",
		RuntimeName:         "qwen3.5:9b",
		MinMemoryGB:         16,
		RecommendedMemoryGB: 16,
	},
	{
		ID:                  "axon-agent",
		Label:               "Axon Agent",
		Description:         "Tool-calling workhorse for multi-step agent tasks; runs light but wants memory headroom.",
		RuntimeName:         "gpt-oss:20b",
		MinMemoryGB:         16,
		RecommendedMemoryGB: 24,
	},
	{
		ID:                  "axon-code-pro",
		Label:               "Axon Code Pro",
		Description:         "Strongest local coding agent with a long context for large projects.",
		RuntimeName:         "qwen3-coder:30b",
		MinMemoryGB:         24,
		RecommendedMemoryGB: 32,
	},
	{
		ID:                  "axon-frontier",
		Label:               "Axon Frontier",
		Description:         "Frontier-quality local model for demanding reasoning and agentic coding.",
		RuntimeName:         "qwen3.6:35b",
		MinMemoryGB:         32,
		RecommendedMemoryGB: 40,
	},
}

type ModelMessage struct {
	Role      string          `json:"role"`
	Content   string          `json:"content"`
	Thinking  string          `json:"thinking,omitempty"`
	ToolCalls []ModelToolCall `json:"tool_calls,omitempty"`
}

type ModelToolCall struct {
	Function ModelToolFunction `json:"function"`
}

type ModelToolFunction struct {
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments"`
}

type localModelListResponse struct {
	Models []struct {
		Name string `json:"name"`
	} `json:"models"`
}

type modelStreamResponse struct {
	Message *struct {
		Content   string          `json:"content"`
		Thinking  string          `json:"thinking"`
		ToolCalls []ModelToolCall `json:"tool_calls"`
	} `json:"message"`
	Response string `json:"response"`
	Error    string `json:"error"`
	Done     bool   `json:"done"`
}

type modelChatResponse struct {
	Message ModelMessage `json:"message"`
	Error   string       `json:"error"`
}

func ModelBaseURL() string {
	baseURL := strings.TrimSpace(os.Getenv("AXON_MODELS_URL"))
	if baseURL == "" {
		baseURL = "http://127.0.0.1:11434"
	}
	return strings.TrimRight(baseURL, "/")
}

func ModelName(request ChatRequest) string {
	if strings.TrimSpace(os.Getenv("AXON_MODELS_MODEL")) != "" {
		return strings.TrimSpace(os.Getenv("AXON_MODELS_MODEL"))
	}
	if strings.TrimSpace(request.Model) != "" {
		return RuntimeModelName(strings.TrimSpace(request.Model))
	}
	return RuntimeModelName(DefaultModelID())
}

func RuntimeModelName(modelID string) string {
	trimmedModelID := strings.TrimSpace(modelID)
	for _, model := range modelCatalog {
		if model.ID == trimmedModelID {
			return model.RuntimeName
		}
	}
	return trimmedModelID
}

// DefaultModelID picks the most capable model that still runs comfortably on
// the host. When nothing is a comfortable fit it falls back to the lightest
// catalog entry so a fresh install always has a usable selection.
func DefaultModelID() string {
	hostMemoryGB := HostMemoryGB()
	defaultModelID := ""
	for _, model := range modelCatalog {
		if modelCompatibility(hostMemoryGB, model.MinMemoryGB, model.RecommendedMemoryGB) == ModelCompatibilityGreat {
			defaultModelID = model.ID
		}
	}
	if defaultModelID != "" {
		return defaultModelID
	}
	return modelCatalog[0].ID
}

// modelCompatibility classifies a model against the host memory. A zero host
// value means detection failed, so the model is treated as comfortable to avoid
// hiding the whole catalog.
func modelCompatibility(hostMemoryGB, minMemoryGB, recommendedMemoryGB int) string {
	if hostMemoryGB <= 0 {
		return ModelCompatibilityGreat
	}
	if hostMemoryGB >= recommendedMemoryGB {
		return ModelCompatibilityGreat
	}
	if hostMemoryGB >= minMemoryGB {
		return ModelCompatibilityOK
	}
	return ModelCompatibilityUnsupported
}

func CatalogModel(modelID string) catalogModel {
	trimmedModelID := strings.TrimSpace(modelID)
	for _, model := range modelCatalog {
		if model.ID == trimmedModelID {
			return model
		}
	}
	return catalogModel{
		ID:          trimmedModelID,
		Label:       "Selected Axon model",
		Description: "",
		RuntimeName: trimmedModelID,
	}
}

func PublicError(err error) ErrorDetail {
	var userError UserError
	if errors.As(err, &userError) {
		return ErrorDetail{
			Field:   userError.Field,
			Code:    strings.ToUpper(userError.Code),
			Message: userError.Message,
		}
	}

	return ErrorDetail{
		Code:    "AI_RUNTIME_ERROR",
		Message: sanitizeRuntimeModelNames(err.Error()),
	}
}

func sanitizeRuntimeModelNames(message string) string {
	safeMessage := message
	for _, model := range modelCatalog {
		safeMessage = strings.ReplaceAll(safeMessage, model.RuntimeName, model.Label)
	}
	return safeMessage
}

func ListModels(ctx context.Context, selectedModel string) ([]ModelInfo, error) {
	modelName := strings.TrimSpace(selectedModel)
	if modelName == "" {
		modelName = DefaultModelID()
	}

	httpRequest, err := http.NewRequestWithContext(ctx, http.MethodGet, ModelBaseURL()+"/api/tags", nil)
	if err != nil {
		return nil, err
	}

	response, err := http.DefaultClient.Do(httpRequest)
	if err != nil {
		return catalogModelInfo(nil), nil
	}
	defer response.Body.Close()

	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return catalogModelInfo(nil), nil
	}

	var listResponse localModelListResponse
	if err := json.NewDecoder(response.Body).Decode(&listResponse); err != nil {
		return nil, err
	}
	installedRuntimeModels := make(map[string]bool, len(listResponse.Models))
	for _, model := range listResponse.Models {
		installedRuntimeModels[strings.TrimSpace(model.Name)] = true
	}
	return catalogModelInfo(installedRuntimeModels), nil
}

func catalogModelInfo(installedRuntimeModels map[string]bool) []ModelInfo {
	hostMemoryGB := HostMemoryGB()
	models := make([]ModelInfo, 0, len(modelCatalog))
	for _, model := range modelCatalog {
		models = append(models, ModelInfo{
			ID:                  model.ID,
			Label:               model.Label,
			Description:         model.Description,
			ProviderLabel:       "Axon models",
			Available:           installedRuntimeModels != nil && installedRuntimeModels[model.RuntimeName],
			MinMemoryGB:         model.MinMemoryGB,
			RecommendedMemoryGB: model.RecommendedMemoryGB,
			Compatibility:       modelCompatibility(hostMemoryGB, model.MinMemoryGB, model.RecommendedMemoryGB),
		})
	}
	return models
}

func StreamChat(ctx context.Context, request ChatRequest, emit func(StreamEvent) error) error {
	if err := emit(StreamEvent{Type: "status", Status: "Checking local model runtime..."}); err != nil {
		return err
	}
	if err := ensureModelReady(ctx, request); err != nil {
		return err
	}

	// A caller that sends Messages or Tools already owns the conversation and the
	// agent tool loop, so core only builds the prompt and streams the turn. The
	// CLI sends neither, which keeps the original behavior where core builds the
	// prompt and runs its own project tool loop.
	messages := request.Messages
	if len(messages) == 0 {
		trimProjectContextToTokenBudget(request.ProjectContext, maxProjectContextTokens)
		if len(request.Tools) > 0 {
			messages = BuildMessages(request)
		} else {
			builtMessages, err := buildToolAwareMessages(ctx, request, emit)
			if err != nil {
				return err
			}
			messages = builtMessages
		}
	}
	if err := emit(StreamEvent{Type: "status", Status: "Streaming response..."}); err != nil {
		return err
	}
	return streamChatMessages(ctx, request, messages, emit)
}

// TurnResult is one non-streaming planning turn. Messages carries the base
// conversation the turn ran against so a caller that started with none keeps the
// built system and project context, and Message is the assistant reply whose
// ToolCalls decide what runs next.
type TurnResult struct {
	Messages []ModelMessage `json:"messages"`
	Message  ModelMessage   `json:"message"`
}

// PlanTurn runs a single non-streaming model turn with the caller-supplied
// tools and returns the assistant reply. It never executes a tool: the editor
// owns the loop because UI actions can only run in the renderer, so this answers
// only what the model wants to do next.
func PlanTurn(ctx context.Context, request ChatRequest) (TurnResult, error) {
	if err := ensureModelReady(ctx, request); err != nil {
		return TurnResult{}, err
	}

	messages := request.Messages
	if len(messages) == 0 {
		trimProjectContextToTokenBudget(request.ProjectContext, maxProjectContextTokens)
		messages = BuildMessages(request)
	}
	response, err := callChatOnce(ctx, request, messages, request.Tools)
	if err != nil {
		return TurnResult{}, err
	}
	return TurnResult{Messages: messages, Message: response.Message}, nil
}

// ensureModelReady makes sure the local runtime is up and the requested model is
// installed. Both the self-contained and caller-driven chat paths share it so
// the failure modes stay identical no matter who owns the tool loop.
func ensureModelReady(ctx context.Context, request ChatRequest) error {
	if err := StartRuntime(ctx); err != nil {
		return UserError{
			Field:   "runtime",
			Code:    "runtime_unavailable",
			Message: sanitizeRuntimeModelNames(err.Error()),
		}
	}

	selectedModelID := request.Model
	if strings.TrimSpace(selectedModelID) == "" {
		selectedModelID = DefaultModelID()
	}
	selectedModel := CatalogModel(selectedModelID)
	models, err := ListModels(ctx, selectedModelID)
	if err != nil {
		return err
	}
	for _, model := range models {
		if model.ID == selectedModel.ID && model.Available {
			return nil
		}
	}
	return UserError{
		Field:   "model",
		Code:    "model_not_installed",
		Message: selectedModel.Label + " is not installed locally. Download it before chatting.",
	}
}

func buildToolAwareMessages(ctx context.Context, request ChatRequest, emit func(StreamEvent) error) ([]ModelMessage, error) {
	messages := BuildMessages(request)
	if request.FolderPath == nil || strings.TrimSpace(*request.FolderPath) == "" {
		return messages, nil
	}
	if !shouldUseProjectTools(request) {
		return messages, nil
	}

	for round := 0; round < maxProjectToolRounds; round++ {
		if err := emit(StreamEvent{Type: "status", Status: fmt.Sprintf("Reading project context (step %d of %d)...", round+1, maxProjectToolRounds)}); err != nil {
			return nil, err
		}

		planningCtx, cancel := context.WithTimeout(ctx, 45*time.Second)
		response, err := callChatOnce(planningCtx, request, messages, ProjectToolDefinitions())
		cancel()
		if err != nil {
			// Tool planning is an optimization, not the user's answer. When a
			// small local model does not return tool calls quickly enough, feeding
			// the failure text back into the chat makes the model repeat that
			// backend detail to the user. Instead, Axon falls back to the
			// deterministic project probe when it can, then lets the final response
			// use the normal workspace context without leaking the planning failure.
			if probe := AutomaticProjectProbe(ctx, request); probe != "" {
				messages = append(messages, ModelMessage{
					Role:    "tool",
					Content: probe,
				})
			}
			return messages, nil
		}
		if len(response.Message.ToolCalls) == 0 {
			if probe := AutomaticProjectProbe(ctx, request); probe != "" {
				if err := emit(StreamEvent{Type: "status", Status: "Scanning project files..."}); err != nil {
					return nil, err
				}
				messages = append(messages, ModelMessage{
					Role:    "tool",
					Content: probe,
				})
			}
			return messages, nil
		}
		messages = append(messages, response.Message)
		for index, toolCall := range response.Message.ToolCalls {
			callID := toolCallID(round, index)
			if err := emit(StreamEvent{
				Type:       "tool_start",
				ToolCallID: callID,
				ToolName:   toolCall.Function.Name,
				Arguments:  toolCall.Function.Arguments,
			}); err != nil {
				return nil, err
			}

			started := time.Now()
			result, ok := ExecuteProjectTool(ctx, request, toolCall.Function.Name, toolCall.Function.Arguments)
			if err := emit(StreamEvent{
				Type:       "tool_result",
				ToolCallID: callID,
				ToolName:   toolCall.Function.Name,
				Result:     result,
				OK:         ok,
				DurationMS: time.Since(started).Milliseconds(),
			}); err != nil {
				return nil, err
			}

			messages = append(messages, ModelMessage{
				Role:    "tool",
				Content: result,
			})
		}
	}
	messages = append(messages, ModelMessage{
		Role:    "tool",
		Content: "Tool limit reached. Answer with the project information already gathered.",
	})
	return messages, nil
}

// toolCallID keeps the start and result events paired. The model does not
// provide ids, and round/index alone would repeat across turns in the same
// session, so the millisecond prefix makes persisted cards unique.
func toolCallID(round, index int) string {
	return fmt.Sprintf("tool-%d-%d-%d", time.Now().UnixMilli(), round, index)
}

func shouldUseProjectTools(request ChatRequest) bool {
	if request.Action != "ask" {
		return true
	}
	return PromptNeedsProjectContext(request.Prompt)
}

func PromptNeedsProjectContext(prompt string) bool {
	normalizedPrompt := strings.ToLower(strings.TrimSpace(prompt))
	if normalizedPrompt == "" {
		return false
	}
	greetings := map[string]bool{
		"hi": true, "hey": true, "hello": true, "yo": true,
		"hi axon": true, "hey axon": true, "hello axon": true,
	}
	if greetings[normalizedPrompt] {
		return false
	}

	projectTerms := []string{
		"file", "folder", "project", "workspace", "repo", "code", "codebase", "code base", "function",
		"method", "class", "component", "where", "find", "search", "read",
		"implement", "fix", "bug", "error", "diagnostic", "git", "diff", "see my",
	}
	for _, term := range projectTerms {
		if strings.Contains(normalizedPrompt, term) {
			return true
		}
	}
	return len(strings.Fields(normalizedPrompt)) > 6
}

func callChatOnce(ctx context.Context, request ChatRequest, messages []ModelMessage, tools []ProjectToolDefinition) (modelChatResponse, error) {
	// Tool planning intentionally uses a non-streaming chat call because this
	// path needs one complete structured response before it can decide which
	// project tools to run. Streaming partial JSON would reduce perceived
	// latency on slow local models, but it would make tool-call parsing fragile
	// and could execute a half-emitted function call with incomplete arguments.
	payload := chatPayload(request, messages, false)
	if len(tools) > 0 {
		payload["tools"] = tools
	}
	rawPayload, err := json.Marshal(payload)
	if err != nil {
		return modelChatResponse{}, err
	}

	httpRequest, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		ModelBaseURL()+"/api/chat",
		bytes.NewReader(rawPayload),
	)
	if err != nil {
		return modelChatResponse{}, err
	}
	httpRequest.Header.Set("Content-Type", "application/json")

	response, err := http.DefaultClient.Do(httpRequest)
	if err != nil {
		return modelChatResponse{}, err
	}
	defer response.Body.Close()

	if response.StatusCode < 200 || response.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(response.Body, 4096))
		return modelChatResponse{}, fmt.Errorf("Axon models returned %d: %s", response.StatusCode, strings.TrimSpace(string(body)))
	}

	var chatResponse modelChatResponse
	if err := json.NewDecoder(response.Body).Decode(&chatResponse); err != nil {
		return modelChatResponse{}, err
	}
	if chatResponse.Error != "" {
		return modelChatResponse{}, errors.New(chatResponse.Error)
	}
	return chatResponse, nil
}

func streamChatMessages(ctx context.Context, request ChatRequest, messages []ModelMessage, emit func(StreamEvent) error) error {
	payload := chatPayload(request, messages, true)
	// The editor owns the agent loop and passes its full tool catalog on each
	// planning turn. Streaming is used there because the user wants to watch the
	// model think, so the same schemas the non-streaming planning path sends must
	// ride along. Without them the model sees the workbench state but has no tool
	// to call, and it invents a text action such as workbenchAction instead.
	if len(request.Tools) > 0 {
		payload["tools"] = request.Tools
	}
	rawPayload, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	httpRequest, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		ModelBaseURL()+"/api/chat",
		bytes.NewReader(rawPayload),
	)
	if err != nil {
		return err
	}
	httpRequest.Header.Set("Content-Type", "application/json")

	response, err := http.DefaultClient.Do(httpRequest)
	if err != nil {
		return err
	}
	defer response.Body.Close()

	if response.StatusCode < 200 || response.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(response.Body, 4096))
		return fmt.Errorf("Axon models returned %d: %s", response.StatusCode, strings.TrimSpace(string(body)))
	}

	scanner := bufio.NewScanner(response.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	var toolCalls []ModelToolCall
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}

		var chunk modelStreamResponse
		if err := json.Unmarshal([]byte(line), &chunk); err != nil {
			return err
		}
		if chunk.Error != "" {
			return errors.New(chunk.Error)
		}

		delta := chunk.Response
		if chunk.Message != nil {
			if chunk.Message.Thinking != "" {
				if err := emit(StreamEvent{Type: "thought", Thought: chunk.Message.Thinking}); err != nil {
					return err
				}
			}
			delta = chunk.Message.Content
			toolCalls = append(toolCalls, chunk.Message.ToolCalls...)
		}
		if delta != "" {
			if err := emit(StreamEvent{Type: "delta", Delta: delta}); err != nil {
				return err
			}
		}
		if chunk.Done {
			return emit(streamDoneEvent(request, messages, toolCalls))
		}
	}

	if err := scanner.Err(); err != nil {
		return err
	}
	return emit(streamDoneEvent(request, messages, toolCalls))
}

// streamDoneEvent carries the tool calls and the prompt core built for a
// caller-owned planning turn. Without the built messages the editor would have
// to duplicate core's system prompt and project context on every round.
func streamDoneEvent(request ChatRequest, messages []ModelMessage, toolCalls []ModelToolCall) StreamEvent {
	event := StreamEvent{Type: "done", Done: true, ToolCalls: toolCalls}
	if len(request.Messages) == 0 {
		event.Messages = messages
	}
	return event
}

// modelKeepAlive keeps the local model resident between requests. Without it the
// runtime unloads the weights after a short idle window, so every chat pays the
// model load cost again on its first token. Every path that talks to the runtime
// sets the same value so the model stays warm across chat, planning, and inline
// completions.
const modelKeepAlive = "30m"

// modelThink stays off for quick chat and inline completions. Ollama enables
// thinking by default for models such as qwen3, and the runtime holds the
// visible answer until the hidden reasoning finishes. The agent is the
// exception: its reasoning is shown in a collapsible block, so the extra wait
// buys transparency instead of an opaque pause.
const modelThink = false

// modelThinkForAction turns on visible reasoning only for the agent. Other
// actions have nowhere to show the scratchpad, so asking for it would only add
// latency to a response the user expects immediately.
func modelThinkForAction(action string) bool {
	return action == "agent"
}

// modelContextTokens gives the runtime a real working window. Ollama defaults to
// 4096 tokens, which is too small once the agent's tool schemas and the
// conversation history are in play: the context shifts and the model degrades
// into a non-answer instead of emitting tool calls. A long agent thread plus
// the full workbench tool catalog can exceed 16k, which silently drops tools
// from the model's view. Every catalog model supports far more than this.
const modelContextTokens = 32768

func chatPayload(request ChatRequest, messages []ModelMessage, stream bool) map[string]any {
	return map[string]any{
		"model":      ModelName(request),
		"messages":   messages,
		"stream":     stream,
		"think":      modelThinkForAction(request.Action),
		"keep_alive": modelKeepAlive,
		"options": map[string]any{
			"num_ctx":     modelContextTokens,
			"temperature": temperatureForAction(request.Action),
		},
	}
}
