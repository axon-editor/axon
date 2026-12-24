/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExtensionPreviewOpenEvent } from "../../../../shared/extensions/preview";
import {
    createExtensionPreviewHost,
    normalizePreviewOpenRequest,
} from "./previewHost";

const RENDERER_ID = 7;
const OTHER_RENDERER_ID = 9;
const PREVIEW_TIMEOUT_MS = 5000;

afterEach(() => {
    // Fake timers are scoped to the timeout test, so restore the real clock for
    // every test even when an assertion fails early.
    vi.useRealTimers();
});

describe("normalizePreviewOpenRequest", () => {
    it("accepts markdown content requests", () => {
        expect(
            normalizePreviewOpenRequest({
                kind: "markdown",
                content: "# Hello",
                title: "  Notes  ",
            }),
        ).toEqual({
            ok: true,
            request: {
                kind: "markdown",
                content: "# Hello",
                filePath: undefined,
                folderPath: undefined,
                title: "Notes",
            },
        });
    });

    it("rejects unsupported kinds and missing file paths", () => {
        expect(normalizePreviewOpenRequest({ kind: "spreadsheet" })).toEqual({
            ok: false,
            message: 'Unsupported preview kind "spreadsheet".',
        });
        expect(
            normalizePreviewOpenRequest({ kind: "pdf", filePath: "  " }),
        ).toEqual({
            ok: false,
            message: "A pdf preview request must include a filePath.",
        });
        expect(normalizePreviewOpenRequest({ kind: "markdown" })).toEqual({
            ok: false,
            message: "A markdown preview request must include string content.",
        });
    });
});

describe("ExtensionPreviewHost", () => {
    it("sends a preview request and resolves with the renderer result", async () => {
        const sent: { event: ExtensionPreviewOpenEvent | null } = {
            event: null,
        };
        const host = createExtensionPreviewHost({
            sendToRenderer: (rendererId, event) => {
                // The preview must go to the window that invoked the extension, not a
                // focused window that happens to exist later.
                expect(rendererId).toBe(RENDERER_ID);
                sent.event = event;
                return true;
            },
        });

        const pending = host.open(RENDERER_ID, {
            kind: "markdown",
            content: "# Hello",
        });
        expect(sent.event?.request).toEqual({
            kind: "markdown",
            content: "# Hello",
            filePath: undefined,
            folderPath: undefined,
            title: undefined,
        });

        if (!sent.event)
            throw new Error("Expected the preview event to be sent.");
        host.handleResult(RENDERER_ID, {
            requestId: sent.event.requestId,
            result: {
                ok: true,
                message: "Opened markdown preview.",
                previewId: sent.event.previewId,
            },
        });

        await expect(pending).resolves.toEqual({
            ok: true,
            message: "Opened markdown preview.",
            previewId: sent.event.previewId,
        });
    });

    it("ignores a result reported by another renderer", async () => {
        const sent: { event: ExtensionPreviewOpenEvent | null } = {
            event: null,
        };
        const host = createExtensionPreviewHost({
            sendToRenderer: (_rendererId, event) => {
                sent.event = event;
                return true;
            },
        });

        const pending = host.open(RENDERER_ID, {
            kind: "pdf",
            filePath: "/workspace/report.pdf",
        });
        if (!sent.event)
            throw new Error("Expected the preview event to be sent.");
        // Simulate a stale or malicious window acknowledging another window's
        // request. The host must keep waiting for the real renderer.
        host.handleResult(OTHER_RENDERER_ID, {
            requestId: sent.event.requestId,
            result: { ok: true, message: "Wrong window." },
        });
        host.handleResult(RENDERER_ID, {
            requestId: sent.event.requestId,
            result: { ok: true, message: "Opened pdf preview." },
        });

        await expect(pending).resolves.toEqual({
            ok: true,
            message: "Opened pdf preview.",
            previewId: undefined,
        });
    });

    it("fails without sending when no renderer is reachable", async () => {
        const sendToRenderer = vi.fn(() => false);
        const host = createExtensionPreviewHost({ sendToRenderer });

        await expect(
            host.open(RENDERER_ID, {
                kind: "html",
                filePath: "/workspace/index.html",
            }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for previews.",
        });
        // The sender is still attempted once so a destroyed webContents can be
        // distinguished from a request that was rejected before routing.
        expect(sendToRenderer).toHaveBeenCalledTimes(1);
    });

    it("rejects invalid requests before sending", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createExtensionPreviewHost({ sendToRenderer });

        await expect(
            host.open(RENDERER_ID, { kind: "pdf", filePath: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "A pdf preview request must include a filePath.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("times out when the renderer never acknowledges the request", async () => {
        vi.useFakeTimers();
        const host = createExtensionPreviewHost({
            sendToRenderer: () => true,
        });

        const pending = host.open(RENDERER_ID, {
            kind: "media",
            filePath: "/workspace/image.png",
        });
        // Advance exactly to the timeout so the test proves the host does not hang
        // forever when a renderer event is dropped during a reload.
        await vi.advanceTimersByTimeAsync(PREVIEW_TIMEOUT_MS);

        await expect(pending).resolves.toEqual({
            ok: false,
            message: "The preview host did not respond in time.",
        });
    });
});
