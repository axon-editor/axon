/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, describe, expect, it, vi } from "vitest";
import type { TabInfo } from "@axon/tabs-api";
import type { TabsHostRequest } from "../../../shared/tabs/tabs";
import { createTabsHost } from "./tabsHost";

const RENDERER_ID = 5;
const OTHER_RENDERER_ID = 8;
const REQUEST_TIMEOUT_MS = 5000;
const TAB_INFO: TabInfo = {
    path: "/workspace/src/app.ts",
    filePath: "/workspace/src/app.ts",
    title: "app.ts",
    tooltip: "/workspace/src/app.ts",
    active: true,
    virtual: false,
    fileBacked: true,
    pinned: false,
};

afterEach(() => {
    // Restore timers after the timeout test so other tests keep real clock
    // behavior even if an assertion fails first.
    vi.useRealTimers();
});

describe("TabsHost", () => {
    it("routes openFile requests and resolves the renderer tab result", async () => {
        const sent: { request: TabsHostRequest | null } = { request: null };
        const host = createTabsHost({
            sendToRenderer: (rendererId, request) => {
                // Tab operations must target the renderer that invoked the extension,
                // not every open window.
                expect(rendererId).toBe(RENDERER_ID);
                sent.request = request;
                return true;
            },
        });

        const pending = host.openFile(RENDERER_ID, {
            path: "src/app.ts",
            line: 12,
            column: 3,
        });
        if (!sent.request)
            throw new Error("Expected a tabs request to be sent.");
        expect(sent.request).toMatchObject({
            operation: "openFile",
            request: { path: "src/app.ts", line: 12, column: 3 },
        });

        host.handleResult(RENDERER_ID, {
            requestId: sent.request.requestId,
            result: { ok: true, message: "Opened.", tab: TAB_INFO },
        });

        await expect(pending).resolves.toEqual({
            ok: true,
            message: "Opened.",
            tab: TAB_INFO,
        });
    });

    it("supports close, reveal, list, and getActive through the same bridge", async () => {
        const requests: TabsHostRequest[] = [];
        const host = createTabsHost({
            sendToRenderer: (_rendererId, request) => {
                requests.push(request);
                // The test resolves each request through a microtask so the public
                // method still exercises its real await path.
                queueMicrotask(() => {
                    const result =
                        request.operation === "list"
                            ? {
                                  ok: true,
                                  message: "Listed tabs.",
                                  tabs: [TAB_INFO],
                              }
                            : request.operation === "getActive"
                              ? {
                                    ok: true,
                                    message: "Active tab.",
                                    active: TAB_INFO,
                                }
                              : request.operation === "reveal"
                                ? {
                                      ok: true,
                                      message: "Revealed.",
                                      tab: TAB_INFO,
                                  }
                                : { ok: true, message: "Closed." };
                    host.handleResult(RENDERER_ID, {
                        requestId: request.requestId,
                        result,
                    });
                });
                return true;
            },
        });

        await expect(
            host.close(RENDERER_ID, { path: TAB_INFO.path }),
        ).resolves.toEqual({ ok: true, message: "Closed.", tab: undefined });
        await expect(host.reveal(RENDERER_ID, TAB_INFO.path)).resolves.toEqual({
            ok: true,
            message: "Revealed.",
            tab: TAB_INFO,
        });
        await expect(host.list(RENDERER_ID)).resolves.toEqual([TAB_INFO]);
        await expect(host.getActive(RENDERER_ID)).resolves.toEqual(TAB_INFO);
        expect(requests.map((request) => request.operation)).toEqual([
            "close",
            "reveal",
            "list",
            "getActive",
        ]);
    });

    it("rejects invalid requests before sending", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createTabsHost({ sendToRenderer });

        await expect(host.openFile(RENDERER_ID, { path: "" })).resolves.toEqual(
            {
                ok: false,
                message: "A tab path is required.",
            },
        );
        await expect(
            host.openFile(RENDERER_ID, { path: "src/app.ts", line: 0 }),
        ).resolves.toEqual({
            ok: false,
            message: "Tab line must be a positive integer.",
        });
        await expect(host.close(RENDERER_ID, {})).resolves.toEqual({
            ok: false,
            message: "A tab path is required.",
        });
        await expect(host.reveal(RENDERER_ID, "   ")).resolves.toEqual({
            ok: false,
            message: "A tab path is required.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("ignores acknowledgements from another renderer", async () => {
        const sent: { request: TabsHostRequest | null } = { request: null };
        const host = createTabsHost({
            sendToRenderer: (_rendererId, request) => {
                sent.request = request;
                return true;
            },
        });

        const pending = host.reveal(RENDERER_ID, TAB_INFO.path);
        if (!sent.request)
            throw new Error("Expected a tabs request to be sent.");
        host.handleResult(OTHER_RENDERER_ID, {
            requestId: sent.request.requestId,
            result: { ok: true, message: "Wrong window.", tab: TAB_INFO },
        });
        host.handleResult(RENDERER_ID, {
            requestId: sent.request.requestId,
            result: { ok: false, message: "Missing tab." },
        });

        await expect(pending).resolves.toEqual({
            ok: false,
            message: "Missing tab.",
            tab: undefined,
        });
    });

    it("returns empty query values when no renderer is reachable", async () => {
        const host = createTabsHost({ sendToRenderer: () => false });

        await expect(host.list(RENDERER_ID)).resolves.toEqual([]);
        await expect(host.getActive(RENDERER_ID)).resolves.toBeNull();
        await expect(
            host.openFile(RENDERER_ID, { path: "/workspace/app.ts" }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for tabs.",
        });
    });

    it("times out when the renderer never acknowledges a request", async () => {
        vi.useFakeTimers();
        const host = createTabsHost({ sendToRenderer: () => true });

        const pending = host.reveal(RENDERER_ID, TAB_INFO.path);
        await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);

        await expect(pending).resolves.toEqual({
            ok: false,
            message: "The tabs host did not respond in time.",
            tab: undefined,
        });
    });
});
