// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package planning

import (
	"encoding/json"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/planning/board"
	"github.com/GordenArcher/axon-core/internal/agentcli/planning/catalog"
)

// Definitions publishes the Planning and whiteboard tools for the CLI bridge.
func Definitions() []catalog.ToolDefinition { return catalog.Definitions() }

func IsTool(name string) bool { return catalog.IsTool(name) }

func IsWriteTool(name string) bool { return catalog.IsWriteTool(name) }

func WriteSummary(name string, args map[string]any) string {
	return catalog.WriteSummary(name, args)
}

func encodeJSON(value any) (string, error) {
	encoded, err := json.Marshal(value)
	return string(encoded), err
}

// Call executes one Planning tool against the shared workspace database.
func Call(folderPath, name string, args map[string]any) (string, bool) {
	switch name {
	case "planning_list":
		documents, err := ListDocuments(folderPath)
		if err != nil {
			return err.Error(), true
		}
		text, err := encodeJSON(documents)
		return text, err != nil
	case "planning_read":
		id, _, err := board.ReadString(args, "id")
		if err != nil || strings.TrimSpace(id) == "" {
			return "A planning document id is required.", true
		}
		documents, err := ListDocuments(folderPath)
		if err != nil {
			return err.Error(), true
		}
		for _, document := range documents {
			if document.ID == id {
				text, err := encodeJSON(document)
				return text, err != nil
			}
		}
		return "Planning document not found.", true
	case "planning_search":
		query, _, _ := board.ReadString(args, "query")
		query = strings.ToLower(strings.TrimSpace(query))
		if query == "" {
			return "A search query is required.", true
		}
		documents, err := ListDocuments(folderPath)
		if err != nil {
			return err.Error(), true
		}
		matches := make([]Document, 0)
		for _, document := range documents {
			if strings.Contains(strings.ToLower(document.Title+"\n"+document.Content), query) {
				matches = append(matches, document)
			}
		}
		text, err := encodeJSON(matches)
		return text, err != nil
	case "planning_create", "planning_update":
		kind, _, _ := board.ReadString(args, "kind")
		title, _, _ := board.ReadString(args, "title")
		content, hasContent, err := board.ReadString(args, "content")
		if err != nil || kind == "" || strings.TrimSpace(title) == "" || !hasContent {
			return "Planning kind, title, and content are required.", true
		}
		id, _, _ := board.ReadString(args, "id")
		if name == "planning_update" && strings.TrimSpace(id) == "" {
			return "A planning document id is required.", true
		}
		if name == "planning_create" {
			id = ""
		}
		saved, err := SaveDocument(folderPath, DocumentInput{
			ID: id, Kind: kind, Title: title, Content: content,
		})
		if err != nil {
			return err.Error(), true
		}
		text, err := encodeJSON(saved)
		return text, err != nil
	case "planning_delete":
		id, _, _ := board.ReadString(args, "id")
		if strings.TrimSpace(id) == "" {
			return "A planning document id is required.", true
		}
		deleted, err := DeleteDocument(folderPath, id)
		if err != nil {
			return err.Error(), true
		}
		if !deleted {
			return "Planning document not found.", true
		}
		return id, false
	case "planning_board_list":
		kind, _, _ := board.ReadString(args, "kind")
		items, err := ListBoardItems(folderPath)
		if err != nil {
			return err.Error(), true
		}
		summaries := make([]map[string]any, 0, len(items))
		for _, item := range items {
			if kind != "" && item.Kind != kind {
				continue
			}
			summaries = append(summaries, board.SummarizeItem(item.ID, item.Kind, item.CreatedAt, item.UpdatedAt, item.Payload, false))
		}
		text, err := encodeJSON(summaries)
		return text, err != nil
	case "planning_board_read":
		id, err := board.ReadRequiredID(args)
		if err != nil {
			return err.Error(), true
		}
		items, err := ListBoardItems(folderPath)
		if err != nil {
			return err.Error(), true
		}
		for _, item := range items {
			if item.ID == id {
				text, err := encodeJSON(board.SummarizeItem(item.ID, item.Kind, item.CreatedAt, item.UpdatedAt, item.Payload, true))
				return text, err != nil
			}
		}
		return "Board item not found.", true
	case "planning_board_create":
		input, err := board.BuildCreateInput(args)
		if err != nil {
			return err.Error(), true
		}
		saved, err := SaveBoardItem(folderPath, input)
		if err != nil {
			return err.Error(), true
		}
		text, err := encodeJSON(board.SummarizeItem(saved.ID, saved.Kind, saved.CreatedAt, saved.UpdatedAt, saved.Payload, true))
		return text, err != nil
	case "planning_board_update":
		id, err := board.ReadRequiredID(args)
		if err != nil {
			return err.Error(), true
		}
		items, err := ListBoardItems(folderPath)
		if err != nil {
			return err.Error(), true
		}
		var existing *BoardItem
		for index := range items {
			if items[index].ID == id {
				existing = &items[index]
				break
			}
		}
		if existing == nil {
			return "Board item not found.", true
		}
		input, err := board.BuildUpdateInput(existing.ID, existing.Kind, existing.Payload, args)
		if err != nil {
			return err.Error(), true
		}
		saved, err := SaveBoardItem(folderPath, input)
		if err != nil {
			return err.Error(), true
		}
		text, err := encodeJSON(board.SummarizeItem(saved.ID, saved.Kind, saved.CreatedAt, saved.UpdatedAt, saved.Payload, true))
		return text, err != nil
	case "planning_board_delete":
		id, err := board.ReadRequiredID(args)
		if err != nil {
			return err.Error(), true
		}
		deleted, err := DeleteBoardItem(folderPath, id)
		if err != nil {
			return err.Error(), true
		}
		if !deleted {
			return "Board item not found.", true
		}
		return id, false
	default:
		return "Unknown planning tool.", true
	}
}
