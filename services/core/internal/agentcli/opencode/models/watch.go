// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package models

import (
	"context"
	"time"

	"github.com/GordenArcher/axon-core/internal/agentcli/opencode/client"
	"github.com/GordenArcher/axon-core/internal/agentcli/opencode/server"
	"github.com/GordenArcher/axon-core/internal/ai"
)

const (
	watchRetryDelay = time.Second
)

// Watch keeps the CLI model picker aligned with OpenCode's live catalog.
// OpenCode reloads providers and credentials while its server keeps running,
// so a one-time startup read leaves the terminal stale until restart. The
// watcher is best-effort and retries a dropped stream because catalog events
// are not replayed.
func Watch(ctx context.Context, folder string, onChange func([]ai.ModelInfo)) {
	handle, err := server.Ensure(ctx, folder)
	if err != nil {
		return
	}
	watchCatalog(ctx, client.New(handle), onChange)
}

// watchCatalog stays subscribed to the shared event bus and refreshes the
// catalog only for model-affecting events. Non-catalog traffic such as PTY or
// filesystem updates would otherwise cause needless model and provider reads.
func watchCatalog(
	ctx context.Context,
	api *client.Client,
	onChange func([]ai.ModelInfo),
) {
	for ctx.Err() == nil {
		body, err := api.Events(ctx)
		if err != nil {
			if !waitWatchRetry(ctx) {
				return
			}
			continue
		}
		_ = client.ScanEvents(body, func(event client.Event) error {
			if !isCatalogEvent(event.Type) {
				return nil
			}
			refreshCtx, cancel := context.WithTimeout(ctx, catalogReadyTimeout)
			refreshed, loadErr := loadCatalog(refreshCtx, api)
			cancel()
			// An empty catalog can mean OpenCode is still populating providers.
			// Keeping the last good list avoids blanking the picker until the
			// next event or retry reports real models.
			if loadErr == nil && len(refreshed) > 0 && ctx.Err() == nil {
				onChange(refreshed)
			}
			return nil
		})
		_ = body.Close()
		if ctx.Err() != nil {
			return
		}
		if !waitWatchRetry(ctx) {
			return
		}
	}
}

func waitWatchRetry(ctx context.Context) bool {
	timer := time.NewTimer(watchRetryDelay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}

// isCatalogEvent mirrors the editor provider watcher so both surfaces refresh
// on the same provider, credential, model, config, and installation changes.
func isCatalogEvent(eventType string) bool {
	switch eventType {
	case "provider.updated",
		"credential.updated",
		"credential.switched",
		"model.updated",
		"integration.updated",
		"models-dev.refreshed",
		"agent.updated",
		"config.updated",
		"installation.updated",
		"installation.update-available":
		return true
	}
	return false
}
