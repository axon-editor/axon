// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package run

import (
	"context"
	"encoding/json"
	"strconv"
	"strings"
	"time"

	opencodeclient "github.com/GordenArcher/axon-core/internal/agentcli/opencode/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/opencode/run/permission"
	"github.com/GordenArcher/axon-core/internal/agentcli/opencode/run/subagent"
	tuiclient "github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
)

const (
	// The context endpoint can take a moment on a large session, but the event
	// scanner waits on this call. Two seconds caps a stalled server without
	// dropping the turn, and the refresh interval keeps a long tool loop from
	// paying that cost on every step.
	contextUsageTimeout    = 2 * time.Second
	contextRefreshInterval = 3 * time.Second
	backgroundJobTimeout   = 2 * time.Second
)

// handler keeps the per-turn maps the event stream needs. OpenCode sends tool
// names, inputs, and results as separate events, so the handler stitches them
// back into the single card the transcript renders.
type handler struct {
	ctx        context.Context
	api        *opencodeclient.Client
	sessionID  string
	send       func(tuiclient.Event) error
	decisions  <-chan tuiclient.Decision
	questions  <-chan tuiclient.QuestionAnswer
	toolNames  map[string]string
	toolInputs map[string]map[string]any
	subagents  *subagent.Registry
	usage      tuiclient.UsageInfo
	// usageUpdated marks that the provider sent session totals. Until it does,
	// per-step usage is summed because older servers only emit step.ended.
	usageUpdated    bool
	lastContextRead time.Time
	done            bool
}

// newHandler is built per turn because tool maps are scoped to one provider
// session. Reusing them would leak a tool name from an old conversation into a
// resumed one.
func newHandler(
	ctx context.Context,
	api *opencodeclient.Client,
	sessionID string,
	send func(tuiclient.Event) error,
	decisions <-chan tuiclient.Decision,
	questions <-chan tuiclient.QuestionAnswer,
) *handler {
	return &handler{
		ctx:        ctx,
		api:        api,
		sessionID:  sessionID,
		send:       send,
		decisions:  decisions,
		questions:  questions,
		toolNames:  make(map[string]string),
		toolInputs: make(map[string]map[string]any),
		subagents:  subagent.New(),
	}
}

// handle filters the shared provider event bus to this session. Subagent text
// and tool calls are deliberately dropped so they do not look like the main
// agent's work in the transcript. Approvals and questions are still routed:
// a child blocked on one would otherwise hang the whole turn.
func (h *handler) handle(event opencodeclient.Event) error {
	data := event.Data
	if data == nil {
		data = map[string]any{}
	}
	// session.created is the only event carrying the parent link, so register
	// it before the root-session filter drops the child's later events.
	if event.Type == "session.created" {
		h.subagents.Register(
			stringValue(data, "sessionID"),
			stringValue(data, "parentID"),
		)
		return nil
	}
	eventSessionID := stringValue(data, "sessionID")
	form, isForm := formFromEvent(data)
	if eventSessionID == "" && isForm {
		eventSessionID = strings.TrimSpace(form.SessionID)
	}
	if eventSessionID != "" && eventSessionID != h.sessionID {
		if !h.subagents.IsDescendant(eventSessionID, h.sessionID) {
			return nil
		}
		switch event.Type {
		case "session.tool.input.started":
			// Child tool names still label the approval prompt even though the
			// child's running card stays out of the parent transcript.
			if id := stringValue(data, "id"); id != "" {
				if name := stringValue(data, "name"); name != "" {
					h.toolNames[id] = name
				}
			}
		case "permission.asked":
			return h.permissionAsked(data)
		case "question.asked", "question.v2.asked":
			return h.questionAsked(data)
		case "form.created":
			if isForm {
				return h.formAsked(form)
			}
		}
		return nil
	}

	switch event.Type {
	case "session.reasoning.delta":
		if thought := stringValue(data, "delta"); thought != "" {
			return h.emit(tuiclient.Event{Kind: tuiclient.Thought, Text: thought})
		}
	case "session.text.delta":
		if delta := stringValue(data, "delta"); delta != "" {
			return h.emit(tuiclient.Event{Kind: tuiclient.Delta, Text: delta})
		}
	case "session.tool.input.started":
		if id := stringValue(data, "id"); id != "" {
			if name := stringValue(data, "name"); name != "" {
				h.toolNames[id] = name
			}
		}
	case "session.tool.called":
		h.toolCalled(data)
	case "session.tool.success", "session.tool.failed":
		h.toolFinished(event.Type, data)
	case "permission.asked":
		return h.permissionAsked(data)
	case "question.asked", "question.v2.asked":
		return h.questionAsked(data)
	case "form.created":
		if isForm {
			return h.formAsked(form)
		}
	case "session.status":
		return h.statusValue(data)
	case "session.execution.started":
		return h.emit(tuiclient.Event{Kind: tuiclient.Status, Text: "Thinking..."})
	case "session.synthetic":
		return h.backgroundNotice(data)
	case "session.step.started":
		return h.emit(tuiclient.Event{Kind: tuiclient.Status, Text: "Thinking..."})
	case "session.retry.scheduled":
		return h.emit(tuiclient.Event{Kind: tuiclient.Status, Text: "Retrying..."})
	case "session.compaction.started":
		return h.emit(tuiclient.Event{Kind: tuiclient.Status, Text: "Compacting context..."})
	case "session.compaction.ended":
		h.refreshContext()
		if err := h.emit(tuiclient.Event{
			Kind: tuiclient.Status,
			Text: "Context compacted (" + compactionReason(data) + ").",
		}); err != nil {
			return err
		}
		// Compaction shrinks what the next prompt carries. Pushing the refreshed
		// context percentage now avoids leaving the pre-compaction number in
		// the footer until the next model step reports usage.
		return h.emitUsage()
	case "session.compaction.failed":
		return h.emit(tuiclient.Event{
			Kind: tuiclient.Status,
			Text: "Context compaction failed: " + errorText(data),
		})
	case "session.step.failed":
		// A failed step can still be retried by the provider, so this reports
		// the reason without ending the stream. Its cost and tokens still
		// belong in the footer for servers that only send step usage.
		if err := h.emit(tuiclient.Event{
			Kind: tuiclient.Status,
			Text: "Step failed: " + errorText(data),
		}); err != nil {
			return err
		}
		return h.recordUsage(data, false)
	case "session.usage.updated":
		return h.recordUsage(data, true)
	case "session.step.ended":
		return h.recordUsage(data, false)
	case "session.execution.succeeded":
		// Subagents and background commands run in their own sessions and wake
		// this one with a synthetic message when they finish. Ending the stream
		// on the first execution would drop that follow-up.
		if h.hasBackgroundWork() {
			return h.emit(tuiclient.Event{
				Kind: tuiclient.Status,
				Text: "Waiting for background work...",
			})
		}
		h.done = true
		return h.emit(tuiclient.Event{Kind: tuiclient.Done})
	case "session.execution.interrupted":
		h.done = true
		return h.emit(tuiclient.Event{Kind: tuiclient.Cancelled, Text: "Interrupted."})
	case "session.execution.failed", "session.error":
		h.done = true
		return h.emit(tuiclient.Event{Kind: tuiclient.Error, Text: errorText(data)})
	}
	return nil
}

func (h *handler) questionAsked(data map[string]any) error {
	request, ok := questionFromData(data)
	if !ok {
		return nil
	}
	if err := h.emit(tuiclient.Event{Kind: tuiclient.QuestionAsked, Question: &request}); err != nil {
		return err
	}

	answer, answered := awaitQuestion(h.ctx, h.questions, request.ID)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if !answered || answer.Rejected {
		_ = h.api.RejectQuestion(ctx, request.ID)
		return nil
	}
	_ = h.api.ReplyQuestion(ctx, request.ID, answer.Answers)
	return nil
}

func formFromEvent(data map[string]any) (opencodeclient.FormInfo, bool) {
	raw, ok := data["form"]
	if !ok {
		return opencodeclient.FormInfo{}, false
	}
	encoded, err := json.Marshal(raw)
	if err != nil {
		return opencodeclient.FormInfo{}, false
	}
	var form opencodeclient.FormInfo
	if err := json.Unmarshal(encoded, &form); err != nil {
		return opencodeclient.FormInfo{}, false
	}
	if strings.TrimSpace(form.ID) == "" || strings.TrimSpace(form.SessionID) == "" || len(form.Fields) == 0 {
		return opencodeclient.FormInfo{}, false
	}
	return form, true
}

func formToQuestion(form opencodeclient.FormInfo) tuiclient.QuestionRequest {
	request := tuiclient.QuestionRequest{ID: form.ID, SessionID: form.SessionID}
	for _, field := range form.Fields {
		question := field.Description
		if strings.TrimSpace(question) == "" {
			question = field.Title
		}
		if strings.TrimSpace(question) == "" {
			question = field.Key
		}
		converted := tuiclient.QuestionPrompt{
			Header:   field.Title,
			Question: question,
			Multiple: field.Type == "multiselect",
			Custom:   field.Type != "boolean" && (field.Custom == nil || *field.Custom),
		}
		if field.Type == "boolean" {
			converted.Options = []tuiclient.QuestionOption{{Label: "Yes"}, {Label: "No"}}
		} else {
			for _, option := range field.Options {
				label := option.Label
				if strings.TrimSpace(label) == "" {
					label = option.Value
				}
				converted.Options = append(converted.Options, tuiclient.QuestionOption{
					Label:       label,
					Description: option.Description,
				})
			}
		}
		request.Questions = append(request.Questions, converted)
	}
	return request
}

func (h *handler) formAsked(form opencodeclient.FormInfo) error {
	request := formToQuestion(form)
	if len(request.Questions) == 0 {
		return nil
	}
	if err := h.emit(tuiclient.Event{Kind: tuiclient.QuestionAsked, Question: &request}); err != nil {
		return err
	}

	answer, answered := awaitQuestion(h.ctx, h.questions, request.ID)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if !answered || answer.Rejected {
		_ = h.api.CancelForm(ctx, form.SessionID, form.ID, "Skipped by user.")
		return nil
	}
	_ = h.api.ReplyForm(
		ctx,
		form.SessionID,
		form.ID,
		buildFormAnswer(form.Fields, answer.Answers),
	)
	return nil
}

func buildFormAnswer(fields []opencodeclient.FormField, answers [][]string) map[string]any {
	result := make(map[string]any, len(fields))
	for index, field := range fields {
		raw := []string{}
		if index < len(answers) {
			raw = answers[index]
		}
		result[field.Key] = formFieldAnswer(field, raw)
	}
	return result
}

func formFieldAnswer(field opencodeclient.FormField, raw []string) any {
	encode := func(value string) string {
		for _, option := range field.Options {
			if option.Label == value || option.Value == value {
				if option.Value != "" {
					return option.Value
				}
				return option.Label
			}
		}
		return value
	}
	switch field.Type {
	case "multiselect":
		encoded := make([]string, 0, len(raw))
		for _, value := range raw {
			encoded = append(encoded, encode(value))
		}
		return encoded
	case "boolean":
		selected := ""
		if len(raw) > 0 {
			selected = raw[len(raw)-1]
		}
		return strings.EqualFold(encode(selected), "true") || strings.EqualFold(selected, "yes")
	case "number", "integer":
		selected := ""
		if len(raw) > 1 {
			selected = raw[len(raw)-1]
		} else if len(raw) == 1 {
			selected = raw[0]
		}
		if value, err := strconv.ParseFloat(encode(selected), 64); err == nil {
			if field.Type == "integer" {
				return int64(value)
			}
			return value
		}
		return encode(selected)
	default:
		selected := ""
		if len(raw) > 1 {
			selected = raw[len(raw)-1]
		} else if len(raw) == 1 {
			selected = raw[0]
		}
		return encode(selected)
	}
}

func questionFromData(data map[string]any) (tuiclient.QuestionRequest, bool) {
	encoded, err := json.Marshal(data)
	if err != nil {
		return tuiclient.QuestionRequest{}, false
	}
	var wire opencodeclient.QuestionRequest
	if err := json.Unmarshal(encoded, &wire); err != nil {
		return tuiclient.QuestionRequest{}, false
	}
	id := strings.TrimSpace(wire.RequestID)
	if id == "" {
		id = strings.TrimSpace(wire.ID)
	}
	if id == "" || strings.TrimSpace(wire.SessionID) == "" || len(wire.Questions) == 0 {
		return tuiclient.QuestionRequest{}, false
	}
	request := tuiclient.QuestionRequest{ID: id, SessionID: wire.SessionID}
	for _, prompt := range wire.Questions {
		if strings.TrimSpace(prompt.Question) == "" {
			continue
		}
		converted := tuiclient.QuestionPrompt{
			Header: prompt.Header, Question: prompt.Question, Multiple: prompt.Multiple, Custom: prompt.Custom == nil || *prompt.Custom,
		}
		for _, option := range prompt.Options {
			converted.Options = append(converted.Options, tuiclient.QuestionOption{Label: option.Label, Description: option.Description})
		}
		request.Questions = append(request.Questions, converted)
	}
	return request, len(request.Questions) > 0
}

// awaitQuestion ignores stale answers from a previous prompt because the TUI
// channel lives for the whole turn. Returning on the first mismatch used to
// cancel the current question when a stale response was still queued.
func awaitQuestion(ctx context.Context, questions <-chan tuiclient.QuestionAnswer, id string) (tuiclient.QuestionAnswer, bool) {
	if questions == nil {
		return tuiclient.QuestionAnswer{}, false
	}
	for {
		select {
		case answer, ok := <-questions:
			if !ok {
				return tuiclient.QuestionAnswer{}, false
			}
			if answer.ID != id {
				continue
			}
			return answer, true
		case <-ctx.Done():
			return tuiclient.QuestionAnswer{}, false
		}
	}
}

// isHiddenProviderTool drops the raw question call because OpenCode renders the
// actual prompt through question/form events. Keeping the tool card would show
// the raw questions JSON next to the real question UI.
func isHiddenProviderTool(name string) bool {
	return name == "question" || strings.HasPrefix(name, "mcp__axon_")
}

func (h *handler) emit(event tuiclient.Event) error {
	return h.send(event)
}

// statusKind reads both the v2 status object and the legacy bare string so a
// provider status shape change does not silently freeze the activity line.
func statusKind(value any) string {
	switch typed := value.(type) {
	case string:
		return strings.TrimSpace(typed)
	case map[string]any:
		return stringValue(typed, "type")
	}
	return ""
}

// statusValue keeps the TUI's activity line aligned with the provider state.
// The provider also sends step events, so unknown statuses stay silent instead
// of replacing a more specific message with a generic one.
func (h *handler) statusValue(data map[string]any) error {
	switch statusKind(data["status"]) {
	case "busy":
		return h.emit(tuiclient.Event{Kind: tuiclient.Status, Text: "Working..."})
	case "retry":
		return h.emit(tuiclient.Event{Kind: tuiclient.Status, Text: "Retrying..."})
	}
	return nil
}

// backgroundNotice turns an internal background-result synthetic message into
// a short status. The wrapper XML is for the model, not the transcript; the
// parent's next response is what the user should read.
func (h *handler) backgroundNotice(data map[string]any) error {
	text := stringValue(data, "text")
	if !strings.HasPrefix(text, `<background-result `) {
		return nil
	}
	kind := backgroundResultKind(text)
	status := "Background job finished."
	if kind == "subagent" {
		status = "Background subagent finished."
	}
	return h.emit(tuiclient.Event{Kind: tuiclient.Status, Text: status})
}

func backgroundResultKind(text string) string {
	if !strings.HasPrefix(text, "<background-result") {
		return ""
	}
	tagEnd := strings.IndexByte(text, '>')
	if tagEnd < 0 {
		return ""
	}
	const kindPrefix = `kind="`
	index := strings.Index(text[:tagEnd], kindPrefix)
	if index < 0 {
		return ""
	}
	rest := text[index+len(kindPrefix) : tagEnd]
	end := strings.IndexByte(rest, '"')
	if end < 0 {
		return ""
	}
	return rest[:end]
}

// hasBackgroundWork asks OpenCode whether this session or a nested subagent
// still has running or unconsumed work. Older servers without the experimental
// job endpoint return an error, which keeps the previous finish behavior.
func (h *handler) hasBackgroundWork() bool {
	if h.api == nil || h.sessionID == "" {
		return false
	}
	ctx, cancel := context.WithTimeout(h.ctx, backgroundJobTimeout)
	defer cancel()
	jobs, err := h.api.BackgroundJobs(ctx, h.sessionID)
	return err == nil && len(jobs) > 0
}

// recordUsage turns OpenCode's token events into one display update. Session
// totals win because step events only describe the last model call; summing
// them is the fallback for servers that do not emit session.usage.updated.
func (h *handler) recordUsage(data map[string]any, sessionTotals bool) error {
	if sessionTotals {
		next := usageFromData(data)
		// Usage events carry token and cost totals only. Keeping the fetched
		// context fields stops the percentage from flickering off every time
		// a new total arrives inside the refresh interval.
		next.ContextMeasured = h.usage.ContextMeasured
		next.ContextLimit = h.usage.ContextLimit
		next.ContextEstimated = h.usage.ContextEstimated
		h.usage = next
		h.usageUpdated = true
	} else if !h.usageUpdated {
		// Per-step events describe only one model call. Summing them keeps a
		// usable total on older servers until a session total replaces it.
		step := usageFromData(data)
		h.usage.InputTokens += step.InputTokens
		h.usage.OutputTokens += step.OutputTokens
		h.usage.ReasoningTokens += step.ReasoningTokens
		h.usage.CacheReadTokens += step.CacheReadTokens
		h.usage.CacheWriteTokens += step.CacheWriteTokens
		h.usage.CostUSD += step.CostUSD
	}

	h.refreshContext()
	return h.emitUsage()
}

func (h *handler) emitUsage() error {
	usage := h.usage
	return h.emit(tuiclient.Event{Kind: tuiclient.Usage, Usage: &usage})
}

// refreshContext keeps the footer percentage close to what the provider is
// actually about to send. The endpoint is experimental and can be absent, so a
// failure leaves the previous numbers in place instead of clearing the footer.
func (h *handler) refreshContext() {
	if h.api == nil || time.Since(h.lastContextRead) < contextRefreshInterval {
		return
	}
	// Mark the attempt before the call, not after it. A timed-out fetch must
	// still hold off the next one or a slow server would stall every step.
	h.lastContextRead = time.Now()

	ctx, cancel := context.WithTimeout(h.ctx, contextUsageTimeout)
	defer cancel()
	usage, err := h.api.ContextUsage(ctx, h.sessionID)
	if err != nil {
		return
	}
	h.usage.ContextMeasured = usage.Window.Measured
	h.usage.ContextLimit = usage.Window.Limit
	// Only the live source comes from measured prompt parts. Labelling an
	// estimate as exact would make the percentage look more trustworthy.
	h.usage.ContextEstimated = usage.Prompt.Source == "estimated"
}

func usageFromData(data map[string]any) tuiclient.UsageInfo {
	// Missing cache or tokens objects are valid on error and older payloads.
	// Reading through nil maps yields zero values instead of a panic.
	tokens, _ := data["tokens"].(map[string]any)
	cache, _ := tokens["cache"].(map[string]any)
	return tuiclient.UsageInfo{
		InputTokens:      numberValue(tokens, "input"),
		OutputTokens:     numberValue(tokens, "output"),
		ReasoningTokens:  numberValue(tokens, "reasoning"),
		CacheReadTokens:  numberValue(cache, "read"),
		CacheWriteTokens: numberValue(cache, "write"),
		CostUSD:          floatValue(data["cost"]),
	}
}

func compactionReason(data map[string]any) string {
	if reason := stringValue(data, "reason"); reason != "" {
		return reason
	}
	return "auto"
}

// numberValue accepts the float64 JSON decoder output plus integer shapes used
// by tests and future callers that build event data by hand.
func numberValue(data map[string]any, key string) int64 {
	return int64(floatValue(data[key]))
}

func floatValue(value any) float64 {
	switch typed := value.(type) {
	case float64:
		return typed
	case float32:
		return float64(typed)
	case int:
		return float64(typed)
	case int64:
		return float64(typed)
	case json.Number:
		parsed, err := typed.Float64()
		if err != nil {
			return 0
		}
		return parsed
	default:
		return 0
	}
}

// toolCalled opens the running card. The permission bridge may already have
// created a waiting card for the same id, and the TUI merges them by call id so
// the user sees one row move from waiting to running.
func (h *handler) toolCalled(data map[string]any) {
	id := stringValue(data, "id")
	if id == "" {
		return
	}
	name := h.toolNames[id]
	if name == "" {
		name = stringValue(data, "name")
	}
	if name == "" {
		name = "tool"
	}
	if isHiddenProviderTool(name) {
		return
	}
	input, _ := data["input"].(map[string]any)
	if input == nil {
		input = map[string]any{}
	}
	h.toolInputs[id] = input
	_ = h.emit(tuiclient.Event{
		Kind:       tuiclient.ToolStart,
		ToolCallID: id,
		ToolName:   name,
		Arguments:  jsonText(input),
	})
}

// toolFinished keeps the failed path's provider message as the card result.
// Dropping it leaves a red card with no explanation of what went wrong.
func (h *handler) toolFinished(eventType string, data map[string]any) {
	id := stringValue(data, "id")
	if id == "" {
		return
	}
	name := h.toolNames[id]
	if name == "" {
		name = "tool"
	}
	if isHiddenProviderTool(name) {
		delete(h.toolInputs, id)
		return
	}
	ok := eventType == "session.tool.success"
	_ = h.emit(tuiclient.Event{
		Kind:       tuiclient.ToolResult,
		ToolCallID: id,
		ToolName:   name,
		Result:     toolResultText(data),
		OK:         ok,
	})
	delete(h.toolInputs, id)
}

func (h *handler) permissionAsked(data map[string]any) error {
	request, ok := permission.FromData(data)
	if !ok {
		return nil
	}
	toolID := request.Source.ID
	if toolID == "" {
		toolID = request.ID
	}
	name := h.toolNames[toolID]
	if name == "" {
		name = request.Action
	}
	if err := h.emit(tuiclient.Event{
		Kind:         tuiclient.ApprovalRequest,
		ToolCallID:   toolID,
		ToolName:     name,
		Arguments:    permission.Arguments(request),
		Summary:      permission.Summary(request),
		Details:      permission.Details(request),
		AllowSession: true,
	}); err != nil {
		return err
	}

	// The provider is blocked until it gets a reply, so the event scanner waits
	// here on purpose. Emitting the card first is what lets the TUI draw the
	// prompt before the reply unblocks the turn.
	decision, answered := permission.Await(h.ctx, h.decisions, toolID)
	reply := "reject"
	if answered {
		reply = permission.DecisionName(decision)
	}
	// A subagent approval belongs to the child session path, not the root.
	// Falling back to the root keeps older payloads without a session field
	// working the same way they did before.
	replySessionID := request.SessionID
	if replySessionID == "" {
		replySessionID = h.sessionID
	}
	permission.Reply(h.api, replySessionID, request.ID, reply)
	return nil
}

// stringValue trims provider strings because some events pad ids and names with
// whitespace, which would make map lookups miss the row they belong to.
func stringValue(data map[string]any, key string) string {
	value, _ := data[key].(string)
	return strings.TrimSpace(value)
}

// providerError reads the two error shapes OpenCode sends. V2 wraps failures in
// a structured object while older servers send a string or a top-level message.
func providerError(data map[string]any) string {
	if message := stringValue(data, "error"); message != "" {
		return message
	}
	if structured, ok := data["error"].(map[string]any); ok {
		if message := stringValue(structured, "message"); message != "" {
			return message
		}
	}
	return stringValue(data, "message")
}

// errorText uses the provider's error field first. The generic fallback only
// appears when the event carried neither, which is rare but better than an
// empty error card.
func errorText(data map[string]any) string {
	if message := providerError(data); message != "" {
		return message
	}
	return "OpenCode could not complete the request."
}

// jsonText encodes tool arguments for the transcript card. An encoding failure
// returns an empty string so a weird provider payload loses its detail instead
// of ending the turn.
func jsonText(value any) string {
	encoded, err := json.Marshal(value)
	if err != nil {
		return ""
	}
	return string(encoded)
}

// toolResultText joins text parts because providers can split one result across
// several content entries. Falling back to error and message covers tools that
// report failure without a content array.
func toolResultText(data map[string]any) string {
	content, _ := data["content"].([]any)
	parts := make([]string, 0, len(content))
	for _, item := range content {
		entry, _ := item.(map[string]any)
		if text := stringValue(entry, "text"); text != "" {
			parts = append(parts, text)
		}
	}
	if len(parts) > 0 {
		return strings.Join(parts, "\n")
	}
	return providerError(data)
}
