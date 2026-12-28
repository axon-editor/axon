/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";

import { ExtensionAssetTicketRegistry } from "./extensionAssetTickets";

function ticketFrom(url: string) {
    return new URL(url).pathname.slice(1);
}

describe("ExtensionAssetTicketRegistry", () => {
    it("exposes an opaque extension URL instead of the package path", () => {
        const registry = new ExtensionAssetTicketRegistry();
        const url = registry.issue(
            7,
            "/extensions/axon.snake/screenshots/shot-1.png",
        );

        expect(url).toMatch(/^axon:\/\/extension\/[A-Za-z0-9_-]{40,}$/);
        expect(url).not.toContain("axon.snake");
        expect(registry.resolve(ticketFrom(url))).toBe(
            "/extensions/axon.snake/screenshots/shot-1.png",
        );
    });

    it("reuses the session ticket for repeated requests and isolates renderers", () => {
        const registry = new ExtensionAssetTicketRegistry();
        const first = registry.issue(7, "/extensions/axon.snake/icon.png");

        expect(registry.issue(7, "/extensions/axon.snake/icon.png")).toBe(
            first,
        );
        // A different renderer must never receive another renderer's token.
        expect(registry.issue(8, "/extensions/axon.snake/icon.png")).not.toBe(
            first,
        );
    });

    it("keeps a ticket resolvable past the old 10 minute expiry", () => {
        vi.useFakeTimers();
        try {
            vi.setSystemTime(1_000);
            const registry = new ExtensionAssetTicketRegistry();
            const url = registry.issue(7, "/extensions/axon.snake/icon.png");

            // Icons stay mounted in long-lived windows. A wall-clock expiry here
            // used to make folder expansions render broken images after 10 minutes.
            vi.advanceTimersByTime(11 * 60 * 1_000);
            expect(registry.resolve(ticketFrom(url))).toBe(
                "/extensions/axon.snake/icon.png",
            );
        } finally {
            vi.useRealTimers();
        }
    });

    it("revokes every ticket owned by a closed renderer", () => {
        const registry = new ExtensionAssetTicketRegistry();
        const closedUrl = registry.issue(
            8,
            "/extensions/axon.snake/revoked.png",
        );
        const openUrl = registry.issue(7, "/extensions/axon.snake/open.png");

        registry.releaseRenderer(8);
        expect(registry.resolve(ticketFrom(closedUrl))).toBeNull();
        expect(registry.resolve(ticketFrom(openUrl))).toBe(
            "/extensions/axon.snake/open.png",
        );
    });

    it("rejects unknown tokens instead of resolving a path", () => {
        const registry = new ExtensionAssetTicketRegistry();
        expect(registry.resolve("not-a-real-ticket")).toBeNull();
        expect(registry.resolve("")).toBeNull();
    });
});

vi.mock("electron", () => ({
    ipcMain: { handle: vi.fn() },
}));
