// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package agentcli

import (
	"testing"
	"time"

	store "github.com/GordenArcher/axon-core/internal/sessions"
)

func TestFindSessionWorkspaceByID(t *testing.T) {
	t.Setenv("AXON_STATE_DIR", t.TempDir())
	sessions, err := store.Open()
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	record := store.Session{
		ID:        "session-id",
		Workspace: "/tmp/axon",
		Title:     "Saved conversation",
		CreatedAt: time.Now(),
	}
	if err := sessions.UpsertSession(record); err != nil {
		t.Fatalf("upsert session: %v", err)
	}
	if err := sessions.Close(); err != nil {
		t.Fatalf("close store: %v", err)
	}

	workspace, ok := findSessionWorkspace(record.ID)
	if !ok || workspace != "/tmp/axon" {
		t.Fatalf("findSessionWorkspace(%q) = %q, %v", record.ID, workspace, ok)
	}
	if _, ok := findSessionWorkspace("missing"); ok {
		t.Fatal("missing session unexpectedly resolved")
	}
}
