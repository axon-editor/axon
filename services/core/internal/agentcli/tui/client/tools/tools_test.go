// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package tools

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestLocalDefinitionsExposeMutatingTools(t *testing.T) {
	names := map[string]bool{}
	for _, definition := range LocalDefinitions() {
		names[definition.Function.Name] = true
	}
	for _, expected := range []string{WriteFileTool, CreateDirectoryTool, RunCommandTool} {
		if !names[expected] {
			t.Fatalf("missing tool definition %q", expected)
		}
		if !NeedsApproval(expected) {
			t.Fatalf("%q should require approval", expected)
		}
	}
	if !IsWorkspaceTool("read_file") {
		t.Fatal("read_file should be a workspace tool")
	}
	if NeedsApproval("read_file") {
		t.Fatal("read_file should not require approval")
	}
	if !IsLocalTool(OpenPdfTool) {
		t.Fatal("open_pdf should be a local tool")
	}
	if NeedsApproval(OpenPdfTool) {
		t.Fatal("open_pdf should not require approval")
	}
}

func TestApprovalDetailsForCommand(t *testing.T) {
	summary, details, allowSession := ApprovalDetails(
		RunCommandTool,
		json.RawMessage(`{"command":"go test ./...","description":"run tests"}`),
	)
	if summary != "go test ./..." {
		t.Fatalf("summary = %q", summary)
	}
	if !allowSession {
		t.Fatal("commands should offer allow-for-run")
	}
	if !strings.Contains(details, "run tests") || !strings.Contains(details, "go test ./...") {
		t.Fatalf("details are incomplete: %q", details)
	}
}

func TestExecuteWriteFileWithoutCore(t *testing.T) {
	root := t.TempDir()
	result := Execute(context.Background(), "", root, WriteFileTool, json.RawMessage(
		`{"path":"note.txt","content":"hello"}`,
	))
	if !result.OK {
		t.Fatalf("write failed: %s", result.Content)
	}
	raw, err := os.ReadFile(filepath.Join(root, "note.txt"))
	if err != nil {
		t.Fatalf("read written file: %v", err)
	}
	if string(raw) != "hello" {
		t.Fatalf("file content = %q", raw)
	}
}

func TestExecuteOpenPdf(t *testing.T) {
	root := t.TempDir()
	documents := filepath.Join(root, "docs")
	if err := os.MkdirAll(documents, 0o755); err != nil {
		t.Fatalf("create docs dir: %v", err)
	}
	pdfPath := filepath.Join(documents, "spec.pdf")
	if err := os.WriteFile(pdfPath, []byte("%PDF-1.7"), 0o644); err != nil {
		t.Fatalf("write pdf: %v", err)
	}

	var openedPath string
	originalOpen := openPDFFile
	openPDFFile = func(path string) error {
		openedPath = path
		return nil
	}
	t.Cleanup(func() { openPDFFile = originalOpen })

	result := Execute(context.Background(), "", root, OpenPdfTool, json.RawMessage(
		`{"path":"docs/spec.pdf"}`,
	))
	if !result.OK {
		t.Fatalf("open_pdf failed: %s", result.Content)
	}
	if openedPath != pdfPath {
		t.Fatalf("opened path = %q, want %q", openedPath, pdfPath)
	}
	if !strings.Contains(result.Content, "docs/spec.pdf") {
		t.Fatalf("result does not mention relative path: %q", result.Content)
	}
}

func TestExecuteOpenPdfRejectsNonPdf(t *testing.T) {
	root := t.TempDir()
	notePath := filepath.Join(root, "notes.txt")
	if err := os.WriteFile(notePath, []byte("not a pdf"), 0o644); err != nil {
		t.Fatalf("write note: %v", err)
	}

	originalOpen := openPDFFile
	openPDFFile = func(string) error {
		t.Fatal("opener should not run for non-PDF files")
		return nil
	}
	t.Cleanup(func() { openPDFFile = originalOpen })

	result := Execute(context.Background(), "", root, OpenPdfTool, json.RawMessage(
		`{"path":"notes.txt"}`,
	))
	if result.OK {
		t.Fatalf("expected non-PDF rejection, got %q", result.Content)
	}
}
