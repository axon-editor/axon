// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package bridge

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
)

const (
	maxRequestBodyBytes  = 20 << 20
	fallbackProtocolYear = "2025-11-25"
)

type jsonRPCRequest struct {
	JSONRPC string         `json:"jsonrpc"`
	ID      any            `json:"id"`
	Method  string         `json:"method"`
	Params  map[string]any `json:"params"`
}

type listenerState struct {
	url   string
	token string
}

var (
	stateMu sync.RWMutex
	state   *listenerState
	active  *Context
)

// SetContext attaches one CLI turn to the bridge. Calls arriving before this
// or after ClearContext get an error instead of running against stale state.
func SetContext(ctx *Context) {
	stateMu.Lock()
	active = ctx
	stateMu.Unlock()
}

func ClearContext(ctx *Context) {
	stateMu.Lock()
	if active == ctx {
		active = nil
	}
	stateMu.Unlock()
}

func currentContext() *Context {
	stateMu.RLock()
	defer stateMu.RUnlock()
	return active
}

// Ensure starts the loopback MCP endpoint once per CLI process and returns its
// path-scoped URL and bearer token for the managed OpenCode server.
func Ensure() (string, string, error) {
	stateMu.Lock()
	defer stateMu.Unlock()
	if state != nil {
		return state.url, state.token, nil
	}
	token, err := randomToken()
	if err != nil {
		return "", "", err
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", "", err
	}
	path := "/mcp/" + token
	mux := http.NewServeMux()
	mux.HandleFunc(path, func(writer http.ResponseWriter, request *http.Request) {
		handleMCP(writer, request, token)
	})
	go func() {
		_ = http.Serve(listener, mux)
	}()
	state = &listenerState{
		url:   "http://" + listener.Addr().String() + path,
		token: token,
	}
	return state.url, state.token, nil
}

func randomToken() (string, error) {
	var raw [24]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", errors.New("could not create the Axon MCP bridge token")
	}
	return hex.EncodeToString(raw[:]), nil
}

func writeJSON(writer http.ResponseWriter, status int, payload any) {
	writer.Header().Set("Content-Type", "application/json")
	writer.WriteHeader(status)
	_ = json.NewEncoder(writer).Encode(payload)
}

func handleMCP(writer http.ResponseWriter, request *http.Request, token string) {
	if request.Header.Get("Authorization") != "Bearer "+token {
		writer.WriteHeader(http.StatusNotFound)
		return
	}
	if request.Method == http.MethodGet {
		// The bridge is stateless; OpenCode tolerates 405 when no SSE stream
		// is advertised for server-initiated notifications.
		writer.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	if request.Method != http.MethodPost {
		writer.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	body, err := io.ReadAll(io.LimitReader(request.Body, maxRequestBodyBytes))
	if err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]any{
			"jsonrpc": "2.0",
			"id":      nil,
			"error":   map[string]any{"code": -32600, "message": "Invalid request."},
		})
		return
	}
	var message jsonRPCRequest
	if err := json.Unmarshal(body, &message); err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]any{
			"jsonrpc": "2.0",
			"id":      nil,
			"error":   map[string]any{"code": -32700, "message": "Parse error."},
		})
		return
	}
	if strings.HasPrefix(message.Method, "notifications/") {
		writer.WriteHeader(http.StatusAccepted)
		return
	}
	switch message.Method {
	case "initialize":
		protocol := fallbackProtocolYear
		if requested, ok := message.Params["protocolVersion"].(string); ok && requested != "" {
			protocol = requested
		}
		writeJSON(writer, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      message.ID,
			"result": map[string]any{
				"protocolVersion": protocol,
				"capabilities":    map[string]any{"tools": map[string]any{}},
				"serverInfo":      map[string]any{"name": "axon-cli", "version": "1.0.0"},
			},
		})
	case "tools/list":
		writeJSON(writer, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      message.ID,
			"result":  map[string]any{"tools": Definitions()},
		})
	case "tools/call":
		name, _ := message.Params["name"].(string)
		args, _ := message.Params["arguments"].(map[string]any)
		if args == nil {
			args = map[string]any{}
		}
		text, isError := Call(currentContext(), name, args)
		result := map[string]any{
			"content": []any{map[string]any{"type": "text", "text": text}},
		}
		if isError {
			result["isError"] = true
		}
		writeJSON(writer, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      message.ID,
			"result":  result,
		})
	case "ping":
		writeJSON(writer, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      message.ID,
			"result":  map[string]any{},
		})
	default:
		if message.ID == nil {
			writer.WriteHeader(http.StatusAccepted)
			return
		}
		writeJSON(writer, http.StatusOK, map[string]any{
			"jsonrpc": "2.0",
			"id":      message.ID,
			"error":   map[string]any{"code": -32601, "message": "Method not found."},
		})
	}
}
