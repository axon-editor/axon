// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package server

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

const (
	startupCancelTimeout = 150 * time.Millisecond
	startupCancelLimit   = 2 * time.Second
)

// installFakeOpenCode points PATH at a shell script that pretends to be the
// OpenCode binary. The serve path re-executes this test binary as a tiny HTTP
// server so lifecycle tests do not depend on the developer having OpenCode
// installed or on a Python runtime being available.
func installFakeOpenCode(t *testing.T) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("fake OpenCode wrapper uses a POSIX shell script")
	}
	executable, err := os.Executable()
	if err != nil {
		t.Fatalf("resolve test binary: %v", err)
	}
	directory := t.TempDir()
	scriptPath := filepath.Join(directory, "opencode")
	script := `#!/bin/sh
if [ "$1" = "--version" ]; then
  echo "0.0.0-test"
  exit 0
fi
if [ "$AXON_FAKE_OPENCODE_HANG" = "1" ]; then
  exec sleep 30
fi
port=""
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--port" ]; then
    shift
    port="$1"
  fi
  shift
done
AXON_FAKE_OPENCODE_PORT="$port" exec "$AXON_FAKE_TEST_BINARY" '-test.run=^TestFakeOpenCodeServer$'
`
	if err := os.WriteFile(scriptPath, []byte(script), 0o755); err != nil {
		t.Fatalf("write fake OpenCode script: %v", err)
	}
	t.Setenv("PATH", directory+string(os.PathListSeparator)+os.Getenv("PATH"))
	t.Setenv("HOME", t.TempDir())
	t.Setenv("AXON_STATE_DIR", t.TempDir())
	t.Setenv("AXON_FAKE_TEST_BINARY", executable)

	if output, err := exec.Command(scriptPath, "--version").CombinedOutput(); err != nil {
		t.Fatalf("fake opencode version check: %v: %s", err, output)
	}
	if _, err := exec.LookPath("opencode"); err != nil {
		t.Fatalf("look up fake opencode: %v (PATH=%s)", err, os.Getenv("PATH"))
	}

	resetFakeOpenCodeCache()
	t.Cleanup(func() {
		_ = Stop()
		resetFakeOpenCodeCache()
	})
}

func resetFakeOpenCodeCache() {
	binaryMu.Lock()
	cachedBinary = nil
	binaryExpiry = time.Time{}
	binaryMu.Unlock()
}

// TestFakeOpenCodeServer is the helper process started by the wrapper script.
// It stays alive until stopHandle sends SIGTERM.
func TestFakeOpenCodeServer(t *testing.T) {
	port := os.Getenv("AXON_FAKE_OPENCODE_PORT")
	if port == "" {
		t.Skip("helper process for lifecycle tests")
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/info", func(writer http.ResponseWriter, _ *http.Request) {
		writer.WriteHeader(http.StatusOK)
	})
	if err := http.ListenAndServe("127.0.0.1:"+port, mux); err != nil {
		t.Fatalf("serve fake OpenCode: %v", err)
	}
}

func TestEnsureCancellationStopsStartingServer(t *testing.T) {
	installFakeOpenCode(t)
	t.Setenv("AXON_FAKE_OPENCODE_HANG", "1")

	ctx, cancel := context.WithTimeout(context.Background(), startupCancelTimeout)
	defer cancel()
	started := time.Now()
	handle, err := Ensure(ctx, t.TempDir())
	if handle != nil {
		t.Fatalf("cancelled Ensure returned handle %#v", handle)
	}
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Ensure error = %v, want deadline exceeded", err)
	}
	// The polling loop used to sleep independently of the caller's context.
	// Returning promptly proves cancellation interrupts startup instead of
	// waiting out the full attempt budget.
	if elapsed := time.Since(started); elapsed > startupCancelLimit {
		t.Fatalf("Ensure took %s after context cancellation", elapsed)
	}

	serverMu.Lock()
	currentSet := current != nil
	startingSet := startingHandle != nil
	serverMu.Unlock()
	if currentSet || startingSet {
		t.Fatalf("cancelled startup left state current=%t starting=%t", currentSet, startingSet)
	}
}

func TestEnsureStopsReplacedServer(t *testing.T) {
	installFakeOpenCode(t)

	first, err := Ensure(context.Background(), t.TempDir())
	if err != nil {
		t.Fatalf("start first server: %v", err)
	}
	secondFolder := t.TempDir()
	second, err := Ensure(context.Background(), secondFolder)
	if err != nil {
		t.Fatalf("start second server: %v", err)
	}
	if second.FolderPath != secondFolder {
		t.Fatalf("second server folder = %q", second.FolderPath)
	}
	if first.alive() {
		t.Fatal("switching folders left the previous OpenCode server running")
	}

	reused, err := Ensure(context.Background(), secondFolder)
	if err != nil {
		t.Fatalf("reuse second server: %v", err)
	}
	if reused != second {
		t.Fatal("same folder did not reuse the running server")
	}
}
