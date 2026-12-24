// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package app

import (
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/app/summary"
)

// Farewell builds the terminal summary printed after Bubble Tea leaves the
// alternate screen. Taking the clock as an argument keeps duration assertions
// deterministic while the process still records real elapsed time in Model.
func (m Model) Farewell(now time.Time) string {
	duration := time.Duration(0)
	if !m.startedAt.IsZero() && now.After(m.startedAt) {
		duration = now.Sub(m.startedAt)
	}
	return summary.Render(summary.Input{
		Title:     m.session.Title,
		SessionID: m.session.ID,
		Model:     m.modelID,
		Workspace: m.workspace,
		Duration:  duration,
		Messages:  m.conversation.Messages,
		Usage:     m.usage,
	}, m.width)
}
