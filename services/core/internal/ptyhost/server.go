// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

// Package ptyhost exposes the isolated local server that owns terminal PTYs.
// It deliberately contains no workspace search, indexing, AI, or editor file
// handlers, so those workloads cannot share this process's scheduler, memory
// pressure, or restart lifecycle with a running shell.
package ptyhost

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/GordenArcher/axon-core/internal/terminal"
)

type terminalTicket struct {
	expiresAt     time.Time
	cwd           string
	workspaceRoot string
	launch        terminal.LaunchOptions
}

const (
	maxTerminalLaunchCommandLength = 1024
	maxTerminalLaunchArgs          = 64
	maxTerminalLaunchArgLength     = 4096
	maxTerminalLaunchEnvEntries    = 128
	maxTerminalLaunchEnvKeyLength  = 256
	maxTerminalLaunchEnvValueLen   = 8192
)

// Server owns short-lived terminal capabilities for one Axon launch.
type Server struct {
	authToken string
	ticketMu  sync.Mutex
	tickets   map[string]terminalTicket
}

// New creates a PTY host protected by the per-launch token Electron supplied.
func New(authToken string) *Server {
	return &Server{
		authToken: strings.TrimSpace(authToken),
		tickets:   make(map[string]terminalTicket),
	}
}

func pathInsideRoot(rootPath string, candidatePath string) bool {
	root, rootErr := filepath.Abs(filepath.Clean(rootPath))
	candidate, candidateErr := filepath.Abs(filepath.Clean(candidatePath))
	if rootErr != nil || candidateErr != nil {
		return false
	}
	relative, err := filepath.Rel(root, candidate)
	if err != nil {
		return false
	}
	return relative == "." || (relative != ".." && !strings.HasPrefix(relative, ".."+string(os.PathSeparator)))
}

func sameFilesystemPath(firstPath string, secondPath string) bool {
	first, firstErr := filepath.Abs(filepath.Clean(firstPath))
	second, secondErr := filepath.Abs(filepath.Clean(secondPath))
	if firstErr != nil || secondErr != nil {
		return false
	}
	if resolved, err := filepath.EvalSymlinks(first); err == nil {
		first = resolved
	}
	if resolved, err := filepath.EvalSymlinks(second); err == nil {
		second = resolved
	}
	return first == second
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func (s *Server) consumeTicket(ticket string, requestedCwd string, requestedRoot string) (terminalTicket, bool) {
	if ticket == "" {
		return terminalTicket{}, false
	}
	s.ticketMu.Lock()
	capability, exists := s.tickets[ticket]
	delete(s.tickets, ticket)
	s.ticketMu.Unlock()
	if !exists || !time.Now().Before(capability.expiresAt) {
		return terminalTicket{}, false
	}
	if !sameFilesystemPath(capability.cwd, requestedCwd) ||
		!sameFilesystemPath(capability.workspaceRoot, requestedRoot) {
		return terminalTicket{}, false
	}
	return capability, true
}

func (s *Server) authorizeRequest(r *http.Request) (*http.Request, bool) {
	if r.URL.Path == "/terminal" {
		capability, ok := s.consumeTicket(
			strings.TrimSpace(r.URL.Query().Get("ticket")),
			r.URL.Query().Get("cwd"),
			r.URL.Query().Get("workspaceRoot"),
		)
		if !ok {
			return r, false
		}
		// The ticket carries validated launch options from main. Attach them to
		// the request context so the terminal handler can create the requested
		// profile command or environment without trusting query parameters.
		authorized := r.WithContext(
			terminal.WithLaunchOptions(r.Context(), capability.launch),
		)
		return authorized, true
	}
	return r, s.authenticatedBearer(r)
}

func (s *Server) authenticated(r *http.Request) bool {
	_, ok := s.authorizeRequest(r)
	return ok
}

func (s *Server) authenticatedBearer(r *http.Request) bool {
	const bearerPrefix = "Bearer "
	provided := strings.TrimSpace(strings.TrimPrefix(r.Header.Get("Authorization"), bearerPrefix))
	return strings.HasPrefix(r.Header.Get("Authorization"), bearerPrefix) &&
		s.authToken != "" && len(provided) == len(s.authToken) &&
		subtle.ConstantTimeCompare([]byte(provided), []byte(s.authToken)) == 1
}

func (s *Server) requireBearerAuthentication(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !s.authenticatedBearer(r) {
			writeJSON(w, http.StatusUnauthorized, map[string]any{
				"status": "error",
				"error":  "Axon PTY host authentication failed",
			})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireAuthentication(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authorizedRequest, ok := s.authorizeRequest(r)
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]any{
				"status": "error",
				"error":  "Axon PTY host authentication failed",
			})
			return
		}
		next.ServeHTTP(w, authorizedRequest)
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	if challenge := strings.TrimSpace(r.Header.Get("X-Axon-Challenge")); challenge != "" {
		mac := hmac.New(sha256.New, []byte(s.authToken))
		_, _ = mac.Write([]byte(challenge))
		w.Header().Set("X-Axon-Core-Proof", hex.EncodeToString(mac.Sum(nil)))
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"message": "Axon PTY host running",
	})
}

func normalizeLaunchOptions(command string, args []string, env map[string]string) (terminal.LaunchOptions, error) {
	trimmedCommand := strings.TrimSpace(command)
	if len(trimmedCommand) > maxTerminalLaunchCommandLength || strings.ContainsRune(trimmedCommand, '\x00') {
		return terminal.LaunchOptions{}, os.ErrInvalid
	}
	if len(args) > maxTerminalLaunchArgs {
		return terminal.LaunchOptions{}, os.ErrInvalid
	}
	for _, arg := range args {
		if len(arg) > maxTerminalLaunchArgLength || strings.ContainsRune(arg, '\x00') {
			return terminal.LaunchOptions{}, os.ErrInvalid
		}
	}
	if len(env) > maxTerminalLaunchEnvEntries {
		return terminal.LaunchOptions{}, os.ErrInvalid
	}
	normalizedEnv := make(map[string]string, len(env))
	for key, value := range env {
		if key == "" || len(key) > maxTerminalLaunchEnvKeyLength ||
			strings.ContainsAny(key, "=\x00") || len(value) > maxTerminalLaunchEnvValueLen ||
			strings.ContainsRune(value, '\x00') {
			return terminal.LaunchOptions{}, os.ErrInvalid
		}
		normalizedEnv[key] = value
	}
	return terminal.LaunchOptions{
		Command: trimmedCommand,
		Args:    append([]string(nil), args...),
		Env:     normalizedEnv,
	}, nil
}

func (s *Server) handleTicket(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"status": "error", "error": "method not allowed"})
		return
	}
	var body struct {
		Cwd           string            `json:"cwd"`
		WorkspaceRoot string            `json:"workspaceRoot"`
		Command       string            `json:"command"`
		Args          []string          `json:"args"`
		Env           map[string]string `json:"env"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Cwd == "" || body.WorkspaceRoot == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"status": "error", "error": "terminal workspace and working directory are required"})
		return
	}
	launch, launchErr := normalizeLaunchOptions(body.Command, body.Args, body.Env)
	if launchErr != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"status": "error", "error": launchErr.Error()})
		return
	}
	rootInfo, rootErr := os.Stat(body.WorkspaceRoot)
	cwdInfo, cwdErr := os.Stat(body.Cwd)
	if rootErr != nil || !rootInfo.IsDir() || cwdErr != nil || !cwdInfo.IsDir() {
		writeJSON(w, http.StatusBadRequest, map[string]any{"status": "error", "error": "terminal workspace or working directory is invalid"})
		return
	}
	resolvedRoot, rootErr := filepath.EvalSymlinks(body.WorkspaceRoot)
	resolvedCwd, cwdErr := filepath.EvalSymlinks(body.Cwd)
	if rootErr != nil || cwdErr != nil || !pathInsideRoot(resolvedRoot, resolvedCwd) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"status": "error", "error": "terminal working directory is outside its workspace"})
		return
	}

	randomTicket := make([]byte, 32)
	if _, err := rand.Read(randomTicket); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"status": "error", "error": "could not create terminal capability"})
		return
	}
	ticket := base64.RawURLEncoding.EncodeToString(randomTicket)
	now := time.Now()
	s.ticketMu.Lock()
	for value, capability := range s.tickets {
		if !now.Before(capability.expiresAt) {
			delete(s.tickets, value)
		}
	}
	s.tickets[ticket] = terminalTicket{
		expiresAt:     now.Add(15 * time.Second),
		cwd:           resolvedCwd,
		workspaceRoot: resolvedRoot,
		launch:        launch,
	}
	s.ticketMu.Unlock()
	writeJSON(w, http.StatusOK, map[string]any{
		"status": "ok",
		"data":   map[string]string{"ticket": ticket},
	})
}

func allowedOrigin(origin string) bool {
	switch origin {
	case "", "null", "file://", "http://127.0.0.1:5173", "http://localhost:5173":
		return true
	default:
		return false
	}
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if !allowedOrigin(origin) {
			writeJSON(w, http.StatusForbidden, map[string]any{"status": "error", "error": "origin is not allowed"})
			return
		}
		if origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// StreamRouter exposes only the WebSocket data path. In packaged builds, health
// and ticket creation use the private control socket instead of this loopback
// listener, so reusable credentials never need to accompany terminal bytes.
func (s *Server) StreamRouter() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/terminal", terminal.Handler)
	return corsMiddleware(s.requireAuthentication(mux))
}

// ControlRouter serves low-volume authenticated operations over a private Unix
// socket or Windows named pipe. It intentionally has no terminal stream route.
func (s *Server) ControlRouter() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", s.handleHealth)
	mux.HandleFunc("/terminal/health", terminal.HealthHandler)
	mux.HandleFunc("/terminal/shell", terminal.ShellHandler)
	mux.HandleFunc("/terminal/ticket", s.handleTicket)
	return s.requireBearerAuthentication(mux)
}

// Router combines stream and control routes for local development and tests
// that intentionally run the PTY host on one disposable loopback listener.
func (s *Server) Router() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", s.handleHealth)
	mux.HandleFunc("/terminal", terminal.Handler)
	mux.HandleFunc("/terminal/health", terminal.HealthHandler)
	mux.HandleFunc("/terminal/shell", terminal.ShellHandler)
	mux.HandleFunc("/terminal/ticket", s.handleTicket)
	return corsMiddleware(s.requireAuthentication(mux))
}
