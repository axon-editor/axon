// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package usage

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
)

const (
	tokensPerThousand    = 1_000
	tokensPerMillion     = 1_000_000
	percentScale         = 100
	subCentCostThreshold = 0.01
	emptyUsageReport     = "No usage reported for this session yet."
)

// Label condenses the provider's counters into the one line the footer has
// room for. Input and output stay separate so cache and reasoning fields do
// not crowd out the numbers most turns are judged by.
func Label(value *client.UsageInfo) string {
	if value == nil {
		return ""
	}

	parts := make([]string, 0, 3)
	if value.InputTokens > 0 || value.OutputTokens > 0 {
		parts = append(
			parts,
			formatTokens(value.InputTokens)+"↑ "+formatTokens(value.OutputTokens)+"↓",
		)
	}
	if value.ContextLimit > 0 && value.ContextMeasured > 0 {
		percent := value.ContextMeasured * percentScale / value.ContextLimit
		label := fmt.Sprintf("ctx %d%%", percent)
		// The tilde marks values OpenCode estimated from text instead of
		// measuring from prompt parts, so users know how far to trust it.
		if value.ContextEstimated {
			label = fmt.Sprintf("ctx ~%d%%", percent)
		}
		parts = append(parts, label)
	}
	if value.CostUSD > 0 {
		parts = append(parts, formatCost(value.CostUSD))
	}
	return strings.Join(parts, " · ")
}

// Report expands the same counters for the /usage command so the transcript
// shows exact token counts and context totals that the one-line footer has to
// abbreviate.
func Report(value *client.UsageInfo) string {
	if value == nil {
		return emptyUsageReport
	}

	contextLine := "Context: not reported"
	if value.ContextLimit > 0 && value.ContextMeasured > 0 {
		percent := value.ContextMeasured * percentScale / value.ContextLimit
		estimated := ""
		if value.ContextEstimated {
			estimated = ", estimated"
		}
		contextLine = fmt.Sprintf(
			"Context: %d / %d (%d%%%s)",
			value.ContextMeasured,
			value.ContextLimit,
			percent,
			estimated,
		)
	}

	cost := "$0.00"
	if value.CostUSD > 0 {
		cost = formatCost(value.CostUSD)
	}

	return strings.Join([]string{
		"- Input tokens: " + strconv.FormatInt(value.InputTokens, 10),
		"- Output tokens: " + strconv.FormatInt(value.OutputTokens, 10),
		"- Reasoning tokens: " + strconv.FormatInt(value.ReasoningTokens, 10),
		"- Cache read: " + strconv.FormatInt(value.CacheReadTokens, 10),
		"- Cache write: " + strconv.FormatInt(value.CacheWriteTokens, 10),
		"- " + contextLine,
		"- Cost: " + cost,
	}, "\n")
}

// formatTokens keeps the footer stable as counts grow: three significant shapes
// instead of a number that changes width on every step.
func formatTokens(count int64) string {
	switch {
	case count >= tokensPerMillion:
		return trimTrailingZero(float64(count)/tokensPerMillion) + "M"
	case count >= tokensPerThousand:
		return trimTrailingZero(float64(count)/tokensPerThousand) + "k"
	default:
		return strconv.FormatInt(count, 10)
	}
}

func trimTrailingZero(value float64) string {
	return strings.TrimSuffix(strconv.FormatFloat(value, 'f', 1, 64), ".0")
}

// formatCost keeps sub-cent costs visible. Rounding everything to cents made a
// cheap turn look free even though the provider charged for it.
func formatCost(cost float64) string {
	if cost < subCentCostThreshold {
		return fmt.Sprintf("$%.4f", cost)
	}
	return fmt.Sprintf("$%.2f", cost)
}
