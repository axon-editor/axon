// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package planning

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func setupWorkspace(t *testing.T) string {
	t.Helper()
	t.Setenv("AXON_STATE_DIR", t.TempDir())
	workspace := t.TempDir()
	return workspace
}

func TestDocumentLifecycle(t *testing.T) {
	workspace := setupWorkspace(t)

	createdText, failed := Call(workspace, "planning_create", map[string]any{
		"kind": "task", "title": "Ship import", "content": "## Steps\n\n- read PDF",
	})
	if failed {
		t.Fatalf("planning_create failed: %s", createdText)
	}
	var document Document
	if err := json.Unmarshal([]byte(createdText), &document); err != nil {
		t.Fatalf("decode document: %v", err)
	}
	if document.ID == "" || document.Title != "Ship import" || document.Kind != "task" {
		t.Fatalf("created document = %#v", document)
	}

	listedText, failed := Call(workspace, "planning_list", map[string]any{})
	if failed || !strings.Contains(listedText, document.ID) {
		t.Fatalf("planning_list = %s (failed=%v)", listedText, failed)
	}
	searchText, failed := Call(workspace, "planning_search", map[string]any{"query": "pdf"})
	if failed || !strings.Contains(searchText, document.ID) {
		t.Fatalf("planning_search = %s (failed=%v)", searchText, failed)
	}
	updatedText, failed := Call(workspace, "planning_update", map[string]any{
		"id": document.ID, "kind": "decision", "title": "Ship import", "content": "Updated",
	})
	if failed || !strings.Contains(updatedText, `"kind":"decision"`) {
		t.Fatalf("planning_update = %s (failed=%v)", updatedText, failed)
	}
	if deletedText, failed := Call(workspace, "planning_delete", map[string]any{"id": document.ID}); failed || deletedText != document.ID {
		t.Fatalf("planning_delete = %s (failed=%v)", deletedText, failed)
	}
	if readText, failed := Call(workspace, "planning_read", map[string]any{"id": document.ID}); !failed || readText != "Planning document not found." {
		t.Fatalf("planning_read after delete = %s (failed=%v)", readText, failed)
	}
}

func TestBoardItemLifecycleAndValidation(t *testing.T) {
	workspace := setupWorkspace(t)

	createdText, failed := Call(workspace, "planning_board_create", map[string]any{
		"kind": "sticky", "x": 40.0, "y": 60.0, "text": "Remember this",
	})
	if failed {
		t.Fatalf("planning_board_create failed: %s", createdText)
	}
	var sticky map[string]any
	if err := json.Unmarshal([]byte(createdText), &sticky); err != nil {
		t.Fatalf("decode sticky: %v", err)
	}
	if sticky["id"] == "" || sticky["width"].(float64) != 190 || sticky["color"] != "#fde68a" {
		t.Fatalf("created sticky = %#v", sticky)
	}
	id := sticky["id"].(string)

	updatedText, failed := Call(workspace, "planning_board_update", map[string]any{
		"id": id, "text": "Patched", "dx": 5.0, "dy": -10.0,
	})
	if failed {
		t.Fatalf("planning_board_update failed: %s", updatedText)
	}
	var updated map[string]any
	if err := json.Unmarshal([]byte(updatedText), &updated); err != nil {
		t.Fatalf("decode update: %v", err)
	}
	if updated["x"].(float64) != 45 || updated["y"].(float64) != 50 || updated["text"] != "Patched" {
		t.Fatalf("updated sticky = %#v", updated)
	}

	strokeText, failed := Call(workspace, "planning_board_create", map[string]any{
		"kind": "stroke", "points": []any{10.0, 20.0, 30.0, 40.0},
	})
	if failed {
		t.Fatalf("stroke create failed: %s", strokeText)
	}
	var stroke map[string]any
	if err := json.Unmarshal([]byte(strokeText), &stroke); err != nil {
		t.Fatalf("decode stroke: %v", err)
	}
	strokeID := stroke["id"].(string)
	movedText, failed := Call(workspace, "planning_board_update", map[string]any{
		"id": strokeID, "x": 100.0, "y": 200.0,
	})
	if failed || !strings.Contains(movedText, `"points":[100,200,120,220]`) {
		t.Fatalf("moved stroke = %s (failed=%v)", movedText, failed)
	}

	imageText, failed := Call(workspace, "planning_board_create", map[string]any{
		"kind": "image", "src": "data:image/png;base64,AAAA", "alt": "Mockup",
	})
	if failed {
		t.Fatalf("image create failed: %s", imageText)
	}
	var image map[string]any
	if err := json.Unmarshal([]byte(imageText), &image); err != nil {
		t.Fatalf("decode image: %v", err)
	}
	imageID := image["id"].(string)
	readText, failed := Call(workspace, "planning_board_read", map[string]any{"id": imageID})
	if failed || strings.Contains(readText, "data:image/") || !strings.Contains(readText, `"mimeType":"image/png"`) {
		t.Fatalf("image read = %s (failed=%v)", readText, failed)
	}

	if _, failed := Call(workspace, "planning_board_update", map[string]any{"id": id, "text": "   "}); !failed {
		t.Fatal("empty sticky text should be rejected")
	}
	if deletedText, failed := Call(workspace, "planning_board_delete", map[string]any{"id": id}); failed || deletedText != id {
		t.Fatalf("board delete = %s (failed=%v)", deletedText, failed)
	}
}

func TestDatabasePathUsesSharedWorkspaceDirectory(t *testing.T) {
	workspace := setupWorkspace(t)
	path, err := databasePath(workspace)
	if err != nil {
		t.Fatalf("databasePath: %v", err)
	}
	if !strings.Contains(path, "planning/workspaces") {
		t.Fatalf("unexpected planning path %q", path)
	}
	if _, failed := Call(workspace, "planning_list", map[string]any{}); failed {
		t.Fatal("planning_list should initialize the database")
	}
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("planning database was not created: %v", err)
	}
}
