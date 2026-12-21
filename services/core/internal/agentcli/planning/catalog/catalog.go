// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package catalog

import "strings"

var writeTools = map[string]bool{
	"planning_create": true, "planning_update": true, "planning_delete": true,
	"planning_board_create": true, "planning_board_update": true, "planning_board_delete": true,
}

type ToolDefinition struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

func stringProperty(description string) map[string]any {
	return map[string]any{"type": "string", "description": description}
}

func numberProperty(description string) map[string]any {
	return map[string]any{"type": "number", "description": description}
}

func objectSchema(properties map[string]any, required ...string) map[string]any {
	return map[string]any{
		"type":       "object",
		"properties": properties,
		"required":   required,
	}
}

func boardItemProperties() map[string]any {
	return map[string]any{
		"x":           numberProperty("Canvas x coordinate. Boxed items use their left edge; strokes use their bounding box left edge when patched with x."),
		"y":           numberProperty("Canvas y coordinate. Boxed items use their top edge; strokes use their bounding box top edge when patched with y."),
		"width":       numberProperty("Canvas width. For strokes this is the line thickness instead; strokes have no box width."),
		"height":      numberProperty("Canvas height. Lines and arrows allow negative height to point upward; boxed items need a positive height."),
		"text":        stringProperty("Text shown by a text box or sticky note. Required and non-empty on create."),
		"color":       stringProperty("CSS color for ink, shape stroke, text, or sticky background."),
		"shape":       map[string]any{"type": "string", "enum": []string{"rect", "ellipse", "line", "arrow"}, "description": "Geometry for a shape item."},
		"strokeWidth": numberProperty("Outline thickness for a shape item."),
		"filled":      map[string]any{"type": "boolean", "description": "Whether a rect or ellipse gets a translucent fill."},
		"fontSize":    numberProperty("Font size in canvas pixels for a text item."),
		"points":      map[string]any{"type": "array", "items": map[string]any{"type": "number"}, "description": "Flat [x0, y0, x1, y1, ...] coordinate list for a stroke, with at least two points."},
		"src":         stringProperty("Inline data URL for an image item (data:image/...). Omitted from read output because it can be huge."),
		"alt":         stringProperty("Alternative text for an image item."),
	}
}

// Definitions publishes the same Planning and whiteboard tools the desktop
// editor exposes so terminal OpenCode models can manage Axon cards and boards.
func Definitions() []ToolDefinition {
	board := boardItemProperties()
	updateBoard := make(map[string]any, len(board)+3)
	for key, value := range board {
		updateBoard[key] = value
	}
	updateBoard["dx"] = numberProperty("Horizontal translation applied after any x patch.")
	updateBoard["dy"] = numberProperty("Vertical translation applied after any y patch.")
	updateBoard["id"] = stringProperty("Board item id from planning_board_list.")
	createBoard := make(map[string]any, len(board)+1)
	for key, value := range board {
		createBoard[key] = value
	}
	createBoard["kind"] = map[string]any{"type": "string", "enum": []string{"stroke", "shape", "text", "sticky", "image"}, "description": "Item kind to create."}

	return []ToolDefinition{
		{
			Name:        "planning_list",
			Description: "List the private planning documents (cards) for the current workspace. Use planning_board_list for items drawn on the whiteboard.",
			InputSchema: objectSchema(map[string]any{}),
		},
		{
			Name:        "planning_read",
			Description: "Read one private planning document by its id.",
			InputSchema: objectSchema(map[string]any{"id": stringProperty("Planning document id.")}, "id"),
		},
		{
			Name:        "planning_search",
			Description: "Search private planning titles and content for the current workspace.",
			InputSchema: objectSchema(map[string]any{"query": stringProperty("Text to search for.")}, "query"),
		},
		{
			Name:        "planning_create",
			Description: "Create a private planning document outside the repository.",
			InputSchema: objectSchema(map[string]any{
				"kind":    stringProperty("architecture, decision, task, or note."),
				"title":   stringProperty("Document title."),
				"content": stringProperty("Document content."),
			}, "kind", "title", "content"),
		},
		{
			Name:        "planning_update",
			Description: "Update an existing private planning document.",
			InputSchema: objectSchema(map[string]any{
				"id":      stringProperty("Planning document id."),
				"kind":    stringProperty("architecture, decision, task, or note."),
				"title":   stringProperty("Document title."),
				"content": stringProperty("Document content."),
			}, "id", "kind", "title", "content"),
		},
		{
			Name:        "planning_delete",
			Description: "Delete a private planning document by its id.",
			InputSchema: objectSchema(map[string]any{"id": stringProperty("Planning document id.")}, "id"),
		},
		{
			Name:        "planning_board_list",
			Description: "List everything on the Planning whiteboard for the current workspace as compact JSON: strokes, shapes, text boxes, sticky notes, and images with ids, bounds, colors, and text. Image data URLs are omitted.",
			InputSchema: objectSchema(map[string]any{
				"kind": map[string]any{"type": "string", "enum": []string{"stroke", "shape", "text", "sticky", "image"}, "description": "Optional item kind filter."},
			}),
		},
		{
			Name:        "planning_board_read",
			Description: "Read one Planning whiteboard item by id, including full geometry and text. Image items return metadata and alt text instead of the inline data URL.",
			InputSchema: objectSchema(map[string]any{"id": stringProperty("Board item id.")}, "id"),
		},
		{
			Name:        "planning_board_create",
			Description: "Create an item on the Planning whiteboard. Kinds: stroke (freehand points), shape (rect, ellipse, line, arrow), text, sticky, or image. Positions are canvas coordinates; omitting a field uses a sensible default.",
			InputSchema: objectSchema(createBoard, "kind"),
		},
		{
			Name:        "planning_board_update",
			Description: "Patch an existing Planning whiteboard item in place. Only supplied fields change; omitted fields keep their stored values. Use planning_board_read first, then send only the patch. dx and dy translate any item.",
			InputSchema: objectSchema(updateBoard, "id"),
		},
		{
			Name:        "planning_board_delete",
			Description: "Delete one item from the Planning whiteboard by id.",
			InputSchema: objectSchema(map[string]any{"id": stringProperty("Board item id.")}, "id"),
		},
	}
}

func IsTool(name string) bool {
	switch name {
	case "planning_list", "planning_read", "planning_search",
		"planning_create", "planning_update", "planning_delete",
		"planning_board_list", "planning_board_read",
		"planning_board_create", "planning_board_update", "planning_board_delete":
		return true
	default:
		return false
	}
}

func IsWriteTool(name string) bool {
	return writeTools[name]
}

func WriteSummary(name string, args map[string]any) string {
	if title, ok := args["title"].(string); ok && strings.TrimSpace(title) != "" {
		return title
	}
	if id, ok := args["id"].(string); ok && strings.TrimSpace(id) != "" {
		return id
	}
	if kind, ok := args["kind"].(string); ok && strings.TrimSpace(kind) != "" {
		return kind
	}
	return name
}
