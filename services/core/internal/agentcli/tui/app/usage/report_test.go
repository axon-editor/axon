// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package usage

import (
	"strings"
	"testing"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/client"
)

func TestLabelCondensesUsageForFooter(t *testing.T) {
	label := Label(&client.UsageInfo{
		InputTokens:      12_400,
		OutputTokens:     300,
		CostUSD:          0.0042,
		ContextMeasured:  34_000,
		ContextLimit:     100_000,
		ContextEstimated: true,
	})
	if label != "12.4k↑ 300↓ · ctx ~34% · $0.0042" {
		t.Fatalf("usage label = %q", label)
	}
}

func TestReportExpandsUsageCounters(t *testing.T) {
	report := Report(&client.UsageInfo{
		InputTokens:      1_200,
		OutputTokens:     300,
		ReasoningTokens:  40,
		CacheReadTokens:  800,
		CacheWriteTokens: 100,
		CostUSD:          0.0042,
		ContextMeasured:  34_000,
		ContextLimit:     100_000,
		ContextEstimated: true,
	})
	for _, expected := range []string{
		"Input tokens: 1200",
		"Output tokens: 300",
		"Reasoning tokens: 40",
		"Cache read: 800",
		"Cache write: 100",
		"Context: 34000 / 100000 (34%, estimated)",
		"Cost: $0.0042",
	} {
		if !strings.Contains(report, expected) {
			t.Fatalf("usage report is missing %q:\n%s", expected, report)
		}
	}
}

func TestReportHandlesMissingUsage(t *testing.T) {
	if report := Report(nil); report != emptyUsageReport {
		t.Fatalf("empty usage report = %q", report)
	}
	report := Report(&client.UsageInfo{})
	if !strings.Contains(report, "Context: not reported") ||
		!strings.Contains(report, "Cost: $0.00") {
		t.Fatalf("partial usage report = %q", report)
	}
}

func TestPanelUsesFixedHeightForReportAndCompactEmptyState(t *testing.T) {
	panel := Panel(&client.UsageInfo{
		InputTokens:     1_200,
		OutputTokens:    300,
		CostUSD:         0.0042,
		ContextMeasured: 34_000,
		ContextLimit:    100_000,
	}, 80)
	lines := strings.Split(panel, "\n")
	if len(lines) != PanelHeight {
		t.Fatalf("panel lines = %d, want %d", len(lines), PanelHeight)
	}
	for _, expected := range []string{
		"Usage",
		"Input tokens: 1200",
		"Context: 34000 / 100000 (34%)",
		"Cost: $0.0042",
		"esc close",
	} {
		if !strings.Contains(panel, expected) {
			t.Fatalf("usage panel is missing %q:\n%s", expected, panel)
		}
	}
	empty := Panel(nil, 80)
	emptyLines := strings.Split(empty, "\n")
	if len(emptyLines) >= PanelHeight {
		t.Fatalf("empty usage panel lines = %d, want fewer than %d", len(emptyLines), PanelHeight)
	}
	for _, expected := range []string{"Usage", emptyUsageReport, "esc close"} {
		if !strings.Contains(empty, expected) {
			t.Fatalf("empty usage panel is missing %q:\n%s", expected, empty)
		}
	}
}
