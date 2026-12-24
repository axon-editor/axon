/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// These events can change what the OpenCode runtime exposes to Axon. Provider
// and model edits change the catalog, credentials change which entries are
// usable, and installation events change the binary version shown in status.
const OPEN_CODE_CATALOG_EVENTS = new Set([
    "provider.updated",
    "credential.updated",
    "credential.switched",
    "model.updated",
    "integration.updated",
    "models-dev.refreshed",
    "agent.updated",
    "config.updated",
    "installation.updated",
    "installation.update-available",
]);

// The event bus carries PTY, filesystem, and session traffic that does not
// affect model discovery. Filtering here keeps the watcher from triggering a
// full runtime refresh for unrelated workspace activity.
export const isOpenCodeCatalogEvent = (eventType: string): boolean =>
    OPEN_CODE_CATALOG_EVENTS.has(eventType);
