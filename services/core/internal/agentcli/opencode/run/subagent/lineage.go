// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package subagent

// Registry maps child sessions to the parent that spawned them. OpenCode
// reports only the immediate parent on session.created, so approval routing
// needs the full chain to recognize a nested subagent as part of this run.
type Registry struct {
	parentBySession map[string]string
}

// New builds an empty registry for one turn. Reusing it across turns would
// keep stale links from an old conversation alive in the shared server event
// stream.
func New() *Registry {
	return &Registry{parentBySession: make(map[string]string)}
}

// Register records one parent link. A session reporting itself as its own
// parent is a malformed payload and would make every later walk loop.
func (r *Registry) Register(sessionID string, parentID string) {
	if sessionID == "" || parentID == "" || sessionID == parentID {
		return
	}
	r.parentBySession[sessionID] = parentID
}

// IsDescendant reports whether sessionID traces back to rootSessionID. The
// visited set protects the walk from a cyclic pair of malformed events while a
// permission request is waiting on the answer.
func (r *Registry) IsDescendant(sessionID string, rootSessionID string) bool {
	if sessionID == "" || rootSessionID == "" || sessionID == rootSessionID {
		return false
	}
	visited := make(map[string]bool)
	current := r.parentBySession[sessionID]
	for current != "" && !visited[current] {
		if current == rootSessionID {
			return true
		}
		visited[current] = true
		current = r.parentBySession[current]
	}
	return false
}
