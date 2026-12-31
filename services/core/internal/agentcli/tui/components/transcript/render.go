// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package transcript

import (
	"bytes"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript/markdown"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/components/transcript/surface"
	"github.com/GordenArcher/axon-core/internal/agentcli/tui/theme"
	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"
)

const (
	toolPreviewLines  = 6
	expandedToolLines = 200
	HitTool           = "tool"
	HitThought        = "thought"
	HitCode           = "code"
)

// Hit is one clickable block in the last rendered transcript. Start and End
// are content rows before the viewport's scroll offset is applied.
type Hit struct {
	Kind      string
	MessageID string
	Block     int
	Start     int
	End       int
}

type localHit struct {
	kind  string
	block int
	start int
	end   int
}

type cachedBlock struct {
	text string
	hits []localHit
}

type Renderer struct {
	width     int
	workspace string
	markdown  *markdown.Renderer
	cache     map[string]cachedBlock
	positions map[string]int
	hits      []Hit
	spinner   string
	thoughtID string
	toolID    string
}

func New() *Renderer {
	return &Renderer{
		cache:     make(map[string]cachedBlock),
		positions: make(map[string]int),
	}
}

// OffsetFor returns the start line of a message in the last rendered layout.
func (r *Renderer) OffsetFor(id string) (int, bool) {
	offset, ok := r.positions[id]
	return offset, ok
}

// Hits returns clickable regions from the last Render call. The app maps these
// content rows through the viewport offset to screen coordinates.
func (r *Renderer) Hits() []Hit {
	return r.hits
}

// SetActivity tells the transcript which thought or tool is currently running.
// Only that block animates, so the rest of the conversation stays cached.
func (r *Renderer) SetActivity(spinner, thoughtID, toolID string) {
	r.spinner = spinner
	r.thoughtID = thoughtID
	r.toolID = toolID
}

// SetWorkspace lets tool cards shorten absolute paths back to the project.
func (r *Renderer) SetWorkspace(workspace string) {
	if workspace == r.workspace {
		return
	}
	r.workspace = workspace
	clear(r.cache)
}

// SetWidth rebuilds the markdown wrap width. Every cached block is discarded
// because line wrapping changes the whole surface.
func (r *Renderer) SetWidth(width int) {
	width = max(24, width)
	if width == r.width && r.markdown != nil {
		return
	}
	r.width = width
	r.markdown = markdown.New(width)
	clear(r.cache)
}

// Render joins the transcript blocks. Only the active message changes while a
// turn streams, so caching every other block keeps long conversations cheap to
// redraw instead of re-parsing the whole markdown history on each delta.
func (r *Renderer) Render(messages []components.Message, active int) string {
	if r.markdown == nil {
		r.SetWidth(r.width)
	}
	width := max(24, r.width)

	blocks := make([]string, 0, len(messages))
	seen := make(map[string]struct{}, len(messages))
	r.positions = make(map[string]int, len(messages))
	r.hits = r.hits[:0]
	line := 0
	for index, message := range messages {
		key := cacheKey(message, index == active, r.spinner, r.thoughtID, r.toolID)
		seen[key] = struct{}{}
		block, ok := r.cache[key]
		if !ok {
			block = r.render(message, width, index == active)
			r.cache[key] = block
		}
		if message.ID != "" {
			r.positions[message.ID] = line
		}
		for _, hit := range block.hits {
			r.hits = append(r.hits, Hit{
				Kind:      hit.kind,
				MessageID: message.ID,
				Block:     hit.block,
				Start:     line + hit.start,
				End:       line + hit.end,
			})
		}
		blocks = append(blocks, block.text)
		line += strings.Count(block.text, "\n") + 2
	}
	for key := range r.cache {
		if _, ok := seen[key]; !ok {
			delete(r.cache, key)
		}
	}

	return strings.Join(blocks, "\n\n")
}

func (r *Renderer) render(message components.Message, width int, active bool) cachedBlock {
	if message.Tool != nil {
		return r.renderTool(message.Tool, width)
	}
	if message.Thinking {
		return r.renderThought(message, width)
	}
	if message.Role == "user" {
		text := renderUser(message.Content, width)
		return cachedBlock{text: text}
	}
	return r.renderAssistant(message, active)
}

func renderUser(content string, width int) string {
	// User turns are the one place with a surface. Keeping the background only
	// here distinguishes the speaker without turning every answer into a panel.
	body := lipgloss.NewStyle().Width(max(20, width-4)).Render(content)
	lines := strings.Split(body, "\n")
	for index := range lines {
		lines[index] = surface.TrimTrailing(lines[index])
		if index == 0 {
			lines[index] = theme.Prompt.Render("Λ") + " " + lines[index]
		} else {
			lines[index] = "  " + lines[index]
		}
	}
	return strings.Join(surface.Block(lines, width, theme.UserSurface()), "\n")
}

type contentPart struct {
	code      bool
	index     int
	text      string
	opening   string
	closing   string
	bodyLines int
}

func (r *Renderer) renderAssistant(message components.Message, active bool) cachedBlock {
	lines := make([]string, 0)
	hits := make([]localHit, 0)
	appendSegment := func(segment []string) int {
		if len(segment) == 0 {
			return -1
		}
		if len(lines) > 0 {
			lines = append(lines, "")
		}
		start := len(lines)
		lines = append(lines, segment...)
		return start
	}
	for _, part := range splitContentParts(message.Content) {
		if !part.code {
			appendSegment(markdownLines(r.markdown.Render(part.text)))
			continue
		}
		input := part.text
		if message.CollapsedCode[part.index] {
			input = collapsedCode(part)
		}
		segment := markdownLines(r.markdown.Render(input))
		if len(segment) == 0 {
			continue
		}
		start := appendSegment(segment)
		hits = append(hits, localHit{
			kind:  HitCode,
			block: part.index,
			start: start,
			end:   len(lines),
		})
	}
	if active {
		cursor := theme.Cursor.Render("▍")
		if len(lines) == 0 {
			lines = []string{cursor}
		} else {
			lines[len(lines)-1] += cursor
		}
	}
	return cachedBlock{text: strings.Join(lines, "\n"), hits: hits}
}

func splitContentParts(content string) []contentPart {
	lines := strings.Split(content, "\n")
	parts := make([]contentPart, 0)
	proseStart := 0
	flushProse := func(end int) {
		if end <= proseStart {
			return
		}
		text := strings.Join(lines[proseStart:end], "\n")
		if strings.TrimSpace(text) != "" {
			parts = append(parts, contentPart{text: text})
		}
	}
	codeIndex := 0
	for index := 0; index < len(lines); {
		if !isFenceOpen(lines[index]) {
			index++
			continue
		}
		flushProse(index)
		opening := lines[index]
		closeIndex := index + 1
		for closeIndex < len(lines) && !isFenceClose(lines[closeIndex], opening) {
			closeIndex++
		}
		closed := closeIndex < len(lines)
		blockEnd := closeIndex
		bodyEnd := closeIndex
		closing := ""
		if closed {
			closing = lines[closeIndex]
			blockEnd = closeIndex + 1
		} else {
			blockEnd = len(lines)
			bodyEnd = len(lines)
		}
		parts = append(parts, contentPart{
			code:      true,
			index:     codeIndex,
			text:      strings.Join(lines[index:blockEnd], "\n"),
			opening:   opening,
			closing:   closing,
			bodyLines: max(0, bodyEnd-(index+1)),
		})
		codeIndex++
		index = blockEnd
		proseStart = index
	}
	flushProse(len(lines))
	return parts
}

func fenceRun(line string) (byte, int, bool) {
	trimmed := strings.TrimLeft(line, " ")
	if len(trimmed) < 3 {
		return 0, 0, false
	}
	marker := trimmed[0]
	if marker != '`' && marker != '~' {
		return 0, 0, false
	}
	count := 0
	for count < len(trimmed) && trimmed[count] == marker {
		count++
	}
	if count < 3 {
		return 0, 0, false
	}
	return marker, count, true
}

func isFenceOpen(line string) bool {
	_, _, ok := fenceRun(line)
	return ok
}

func isFenceClose(line, opening string) bool {
	marker, count, ok := fenceRun(opening)
	if !ok {
		return false
	}
	closeMarker, closeCount, ok := fenceRun(line)
	if !ok || closeMarker != marker || closeCount < count {
		return false
	}
	rest := strings.TrimSpace(strings.TrimLeft(line, " ")[closeCount:])
	return rest == ""
}

func collapsedCode(part contentPart) string {
	label := fmt.Sprintf("… %d lines hidden · click to expand", part.bodyLines)
	if part.bodyLines == 1 {
		label = "… 1 line hidden · click to expand"
	}
	var builder strings.Builder
	builder.WriteString(part.opening)
	builder.WriteString("\n")
	builder.WriteString(label)
	if part.closing != "" {
		builder.WriteString("\n")
		builder.WriteString(part.closing)
	}
	return builder.String()
}

func markdownLines(rendered string) []string {
	lines := splitContent(rendered)
	for index := range lines {
		lines[index] = surface.TrimTrailing(lines[index])
	}
	start := 0
	for start < len(lines) && strings.TrimSpace(lines[start]) == "" {
		start++
	}
	end := len(lines)
	for end > start && strings.TrimSpace(lines[end-1]) == "" {
		end--
	}
	return lines[start:end]
}

func (r *Renderer) renderThought(message components.Message, width int) cachedBlock {
	active := message.ID != "" && message.ID == r.thoughtID

	var header string
	if active {
		header = r.spinner + " " + theme.ThinkingHead.Render("Thinking")
	} else {
		header = theme.ThinkingHead.Render(thoughtHeader(message.Collapsed))
		if message.Collapsed && message.Content != "" {
			// A collapsed block with no text looks like an empty artifact. Keep a
			// one-line preview and the shortcut visible so the reasoning is
			// discoverable without expanding every thought by default.
			header += theme.ToolMeta.Render(
				"  " + thoughtPreview(message.Content) + "  · ctrl+t",
			)
		}
	}
	lines := []string{header}
	if !message.Collapsed && message.Content != "" {
		body := theme.Thinking.Width(max(20, width-2)).Render(message.Content)
		for _, line := range strings.Split(body, "\n") {
			lines = append(lines, "  "+surface.TrimTrailing(line))
		}
	}
	text := strings.Join(lines, "\n")
	return cachedBlock{
		text: text,
		hits: []localHit{{
			kind:  HitThought,
			start: 0,
			end:   len(lines),
		}},
	}
}

func splitContent(content string) []string {
	if content == "" {
		return nil
	}
	return strings.Split(content, "\n")
}

func thoughtHeader(collapsed bool) string {
	if collapsed {
		return "▸ Thought"
	}
	return "▾ Thinking"
}

func thoughtPreview(content string) string {
	content = strings.TrimSpace(surface.Sanitize(content))
	if content == "" {
		return ""
	}
	line := content
	if index := strings.IndexByte(line, '\n'); index >= 0 {
		line = line[:index]
	}
	line = strings.Join(strings.Fields(line), " ")
	return truncateValue(line, 64)
}

func (r *Renderer) renderTool(tool *components.Tool, width int) cachedBlock {
	active := tool.CallID != "" && tool.CallID == r.toolID && tool.Running
	lines := []string{ansi.Truncate(
		toolHeader(tool, r.workspace, active, r.spinner),
		width,
		"…",
	)}
	if meta := toolMeta(tool); meta != "" {
		lines = append(lines, "  "+theme.ToolMeta.Render(meta))
	}

	preview, hidden := toolPreview(tool)
	for _, line := range preview {
		line = ansi.Truncate(line, max(20, width-2), "…")
		lines = append(lines, "  "+theme.ToolResult.Render(line))
	}
	if hidden > 0 {
		hint := fmt.Sprintf("… %d more lines · ctrl+o", hidden)
		if tool.Expanded {
			hint = fmt.Sprintf("… %d more lines remaining", hidden)
		}
		lines = append(lines, "  "+theme.ToolMeta.Render(hint))
	}
	return cachedBlock{
		text: strings.Join(lines, "\n"),
		hits: []localHit{{
			kind:  HitTool,
			start: 0,
			end:   len(lines),
		}},
	}
}

func toolHeader(
	tool *components.Tool,
	workspace string,
	active bool,
	spinner string,
) string {
	name := strings.TrimSpace(surface.Sanitize(tool.Name))
	if name == "" {
		name = "tool"
	}

	header := ""
	if active {
		header = spinner + " " + theme.ToolName.Render(name)
	} else {
		icon := theme.ToolActive.Render("▸")
		switch {
		case tool.Waiting:
			icon = theme.ToolActive.Render("?")
		case tool.Running:
			icon = theme.ToolActive.Render("▸")
		case tool.OK:
			icon = theme.ToolOK.Render("✓")
		default:
			icon = theme.ToolError.Render("✗")
		}
		header = icon + " " + theme.ToolName.Render(name)
	}
	if summary := toolSummary(tool.Name, tool.Arguments, workspace); summary != "" {
		header += "  " + theme.ToolMeta.Render(summary)
	}
	return header
}

func toolMeta(tool *components.Tool) string {
	if tool.Waiting {
		return "waiting for approval"
	}
	if tool.Running {
		return "running"
	}

	parts := make([]string, 0, 4)
	if tool.DurationMS > 0 {
		parts = append(parts, fmt.Sprintf("%dms", tool.DurationMS))
	}
	if lines := resultLineCount(tool.Result); lines > 0 {
		label := "lines"
		if lines == 1 {
			label = "line"
		}
		parts = append(parts, fmt.Sprintf("%d %s", lines, label))
	}
	switch tool.Approval {
	case "once":
		parts = append(parts, "approved once")
	case "turn", "session":
		parts = append(parts, "allowed for session")
	case "denied":
		parts = append(parts, "denied")
	}
	if !tool.OK && tool.Approval != "denied" {
		parts = append(parts, "failed")
	}
	return strings.Join(parts, " · ")
}

func toolSummary(name, rawArguments, workspace string) string {
	rawArguments = strings.TrimSpace(rawArguments)
	if rawArguments == "" || rawArguments == "{}" {
		return ""
	}

	var args struct {
		Path        string `json:"path"`
		Pattern     string `json:"pattern"`
		Query       string `json:"query"`
		URL         string `json:"url"`
		Description string `json:"description"`
		Command     string `json:"command"`
		Workdir     string `json:"workdir"`
		From        string `json:"from"`
		To          string `json:"to"`
		Offset      int    `json:"offset"`
		Limit       int    `json:"limit"`
		Depth       int    `json:"depth"`
	}
	if err := json.Unmarshal([]byte(rawArguments), &args); err != nil {
		return truncateValue(surface.Sanitize(rawArguments), 80)
	}
	switch name {
	case "read", "read_file":
		summary := displayPath(workspace, args.Path)
		if args.Offset > 0 {
			summary += fmt.Sprintf(" · from %d", args.Offset)
		}
		if args.Limit > 0 {
			summary += fmt.Sprintf(" · %d lines", args.Limit)
		}
		return surface.Sanitize(summary)
	case "list", "list_files":
		summary := displayPath(workspace, args.Path)
		if summary == "" {
			summary = "workspace"
		}
		if args.Depth > 0 {
			summary += fmt.Sprintf(" · depth %d", args.Depth)
		}
		return surface.Sanitize(summary)
	case "glob":
		return surface.Sanitize(displayPath(workspace, firstNonEmpty(args.Pattern, args.Path)))
	case "grep", "search_project":
		return surface.Sanitize(firstNonEmpty(args.Query, args.Pattern))
	case "websearch":
		return surface.Sanitize(args.Query)
	case "webfetch":
		return surface.Sanitize(args.URL)
	case "task":
		return surface.Sanitize(firstNonEmpty(args.Description, args.Query))
	case "shell", "run_command":
		summary := args.Command
		if workdir := displayPath(workspace, args.Workdir); workdir != "" && workdir != "." {
			summary += " · " + workdir
		}
		return surface.Sanitize(summary)
	case "write", "write_file", "create_directory", "delete", "remove":
		return surface.Sanitize(displayPath(workspace, args.Path))
	case "move", "rename":
		summary := displayPath(workspace, args.From)
		if to := displayPath(workspace, args.To); to != "" {
			summary += " → " + to
		}
		return surface.Sanitize(summary)
	default:
		var compact bytes.Buffer
		if err := json.Compact(&compact, []byte(rawArguments)); err != nil {
			return truncateValue(surface.Sanitize(rawArguments), 80)
		}
		return truncateValue(surface.Sanitize(compact.String()), 80)
	}
}

func toolPreview(tool *components.Tool) ([]string, int) {
	result := strings.TrimRight(surface.Sanitize(tool.Result), "\n")
	if strings.TrimSpace(result) == "" {
		return nil, 0
	}

	lines := strings.Split(result, "\n")
	limit := toolPreviewLines
	if tool.Expanded {
		limit = expandedToolLines
	}
	if len(lines) <= limit {
		return lines, 0
	}
	hidden := len(lines) - limit
	// Build and test output puts the actionable error at the end, so command
	// cards keep the tail while file reads keep the beginning.
	if tool.Name == "run_command" || tool.Name == "shell" {
		return lines[hidden:], hidden
	}
	return lines[:limit], hidden
}

func displayPath(workspace, value string) string {
	value = strings.TrimSpace(value)
	if value == "" || workspace == "" {
		return value
	}
	root := filepath.Clean(workspace)
	target := filepath.Clean(value)
	if target == root {
		return "."
	}
	relative, err := filepath.Rel(root, target)
	if err != nil || relative == ".." ||
		strings.HasPrefix(relative, ".."+string(filepath.Separator)) {
		return value
	}
	return relative
}

func resultLineCount(result string) int {
	result = strings.TrimSpace(result)
	if result == "" {
		return 0
	}
	return len(strings.Split(result, "\n"))
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

func truncateValue(value string, width int) string {
	runes := []rune(value)
	if len(runes) <= width {
		return value
	}
	return string(runes[:width-1]) + "…"
}

func cacheKey(
	message components.Message,
	active bool,
	spinner string,
	thoughtID string,
	toolID string,
) string {
	toolKey := ""
	activity := ""
	if message.Tool != nil {
		toolKey = fmt.Sprintf(
			"%s|%s|%t|%t|%t|%s|%t|%d|%d|%d",
			message.Tool.CallID,
			message.Tool.Name,
			message.Tool.Running,
			message.Tool.Waiting,
			message.Tool.OK,
			message.Tool.Approval,
			message.Tool.Expanded,
			len(message.Tool.Arguments),
			len(message.Tool.Result),
			message.Tool.DurationMS,
		)
		if message.Tool.CallID != "" && message.Tool.CallID == toolID {
			activity = spinner
		}
	}
	if message.Thinking && message.ID != "" && message.ID == thoughtID {
		activity = spinner
	}
	// Content only grows during a turn, so length plus state is enough to
	// invalidate the block without hashing the full answer on every delta.
	return fmt.Sprintf(
		"%s|%s|%d|%t|%t|%t|%v|%s|%s",
		message.ID,
		message.Role,
		len(message.Content),
		message.Thinking,
		message.Collapsed,
		active,
		message.CollapsedCode,
		toolKey,
		activity,
	)
}
