/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type { WebviewApiHostRequest } from "../../../../../shared/webview/extensionApi/webviewApi";
import { createWebviewHost } from "./webviewHost";

const RENDERER_ID = 111;
const EXTENSION_ID = "axon.test.webview";

describe("WebviewHost", () => {
    it("routes open requests with the validated extension id", async () => {
        const requests: WebviewApiHostRequest[] = [];
        const host = createWebviewHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    host.handleResult(rendererId, {
                        requestId: request.requestId,
                        result: {
                            ok: true,
                            message: "Opened extension webview.",
                        },
                    });
                });
                return true;
            },
        });

        await expect(
            host.open(RENDERER_ID, ` ${EXTENSION_ID} `),
        ).resolves.toEqual({
            ok: true,
            message: "Opened extension webview.",
        });
        expect(requests).toHaveLength(1);
        expect(requests[0]).toMatchObject({
            operation: "open",
            extensionId: EXTENSION_ID,
        });
    });

    it("rejects missing extension ids and unavailable renderers", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createWebviewHost({ sendToRenderer });

        await expect(host.open(RENDERER_ID, "")).resolves.toEqual({
            ok: false,
            message: "Extension id is required.",
        });
        await expect(host.open(RENDERER_ID, 42)).resolves.toEqual({
            ok: false,
            message: "Extension id is required.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();

        const unavailableHost = createWebviewHost({
            sendToRenderer: () => false,
        });
        await expect(
            unavailableHost.open(RENDERER_ID, EXTENSION_ID),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for webviews.",
        });
        await expect(
            unavailableHost.open(null, EXTENSION_ID),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for webviews.",
        });
    });

    it("ignores results from another renderer", async () => {
        vi.useFakeTimers();
        try {
            const host = createWebviewHost({
                sendToRenderer: (rendererId, request) => {
                    queueMicrotask(() => {
                        host.handleResult(rendererId + 1, {
                            requestId: request.requestId,
                            result: {
                                ok: true,
                                message: "Wrong renderer.",
                            },
                        });
                    });
                    return true;
                },
            });

            const result = host.open(RENDERER_ID, EXTENSION_ID);
            await Promise.resolve();
            await Promise.resolve();
            vi.advanceTimersByTime(10_000);
            await expect(result).resolves.toEqual({
                ok: false,
                message: "The webview host did not respond in time.",
            });
        } finally {
            vi.useRealTimers();
        }
    });
});
