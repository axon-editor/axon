/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { isOpenCodeCatalogEvent } from "../../server/catalogEvents";

describe("isOpenCodeCatalogEvent", () => {
    it("refreshes on provider, credential, model, and installation changes", () => {
        for (const eventType of [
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
        ]) {
            expect(isOpenCodeCatalogEvent(eventType)).toBe(true);
        }
    });

    it("ignores unrelated workspace and session activity", () => {
        for (const eventType of [
            "session.text.delta",
            "filesystem.changed",
            "pty.updated",
            "mcp.status.changed",
            "websearch.updated",
        ]) {
            expect(isOpenCodeCatalogEvent(eventType)).toBe(false);
        }
    });
});
