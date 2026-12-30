// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package command

import (
	"strings"

	"github.com/GordenArcher/axon-core/internal/agentcli/tui/fuzzy"
	"github.com/GordenArcher/axon-core/internal/ai"
)

// Split separates the command from its arguments once. Commands are case
// insensitive, and trailing arguments keep their original casing because they
// are search text rather than keywords.
func Split(prompt string) (string, string) {
	body := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(prompt), "/"))
	if body == "" {
		return "", ""
	}
	if index := strings.IndexAny(body, " \t\n"); index >= 0 {
		return strings.ToLower(body[:index]), strings.TrimSpace(body[index+1:])
	}
	return strings.ToLower(body), ""
}

// FilterModels accepts abbreviations across the label, id, and provider so
// "/models oc beam" narrows quickly without requiring the exact model name.
// Each field is scored separately so a query cannot match across two fields by
// accident.
func FilterModels(models []ai.ModelInfo, query string) []ai.ModelInfo {
	if strings.TrimSpace(query) == "" {
		return models
	}
	return fuzzy.FilterFields(models, query, func(model ai.ModelInfo) []string {
		return []string{model.Label, model.ID, model.ProviderLabel}
	})
}

// ExactModel lets "/models opencode/beam-free" switch in one step. Fuzzy
// filtering still opens the picker because a near match is not safe to apply
// without letting the user confirm.
func ExactModel(models []ai.ModelInfo, query string) (ai.ModelInfo, bool) {
	query = strings.TrimSpace(query)
	if query == "" {
		return ai.ModelInfo{}, false
	}
	for _, model := range models {
		if strings.EqualFold(model.ID, query) {
			return model, true
		}
	}
	return ai.ModelInfo{}, false
}
