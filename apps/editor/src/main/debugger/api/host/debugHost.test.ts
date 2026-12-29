/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    DebugClientEvent,
    DebugSessionSnapshot,
    DebuggerAdapterStatus,
} from "@axon/debug-api";
import type {
    DebugApiHostRequest,
    DebugApiHostResult,
} from "../../../../shared/debug/extensionApi/debugApi";
import { createDebugHost } from "./debugHost";

const RENDERER_ID = 91;
const OTHER_RENDERER_ID = 92;
const EXTENSION_ID = "axon.test.debug";
const OTHER_EXTENSION_ID = "axon.other.debug";
const ADAPTER: DebuggerAdapterStatus = {
    id: "node",
    label: "Node.js",
    state: "installed",
    version: "1.0.0",
    detail: "Managed js-debug adapter.",
};
const SNAPSHOT: DebugSessionSnapshot = {
    sessionId: "session-1",
    adapterId: "node",
    state: "running",
    threads: [{ id: 1, name: "main" }],
    stackFrames: [],
    variables: [],
    breakpoints: [],
    currentThreadId: 1,
    currentFrameId: null,
    console: [],
    error: null,
};

const resultFor = (request: DebugApiHostRequest): DebugApiHostResult => {
    if (request.operation === "listAdapters") {
        return {
            ok: true,
            message: "Listed debugger adapters.",
            adapters: [ADAPTER],
        };
    }
    if (request.operation === "start") {
        return {
            ok: true,
            message: "Started node debug session.",
            snapshot: SNAPSHOT,
        };
    }
    if (request.operation === "request") {
        return {
            ok: true,
            message: "Debugger request completed.",
            body: { result: "42" },
        };
    }
    if (request.operation === "stop") {
        return { ok: true, message: "Stopped debug session." };
    }
    return { ok: true, message: "Opened debugger." };
};

const createRespondingHost = () => {
    const requests: DebugApiHostRequest[] = [];
    const host = createDebugHost({
        sendToRenderer: (rendererId, request) => {
            expect(rendererId).toBe(RENDERER_ID);
            requests.push(request);
            queueMicrotask(() => {
                host.handleResult(rendererId, {
                    requestId: request.requestId,
                    result: resultFor(request),
                });
            });
            return true;
        },
    });
    return { host, requests };
};

describe("DebugHost", () => {
    it("routes adapters, session start, requests, stops, and modal opens", async () => {
        const { host, requests } = createRespondingHost();

        await expect(host.listAdapters(RENDERER_ID)).resolves.toEqual([ADAPTER]);
        await expect(
            host.start(RENDERER_ID, {
                adapterId: "node",
                program: "/workspace/index.ts",
                cwd: "/workspace",
                args: ["--inspect"],
                rootPath: "/workspace",
                breakpoints: [
                    { filePath: "/workspace/index.ts", lineNumber: 4 },
                ],
            }),
        ).resolves.toEqual({
            ok: true,
            message: "Started node debug session.",
            snapshot: SNAPSHOT,
        });
        await expect(
            host.request(RENDERER_ID, {
                sessionId: "session-1",
                command: "evaluate",
                arguments: { expression: "42" },
            }),
        ).resolves.toEqual({
            ok: true,
            message: "Debugger request completed.",
            body: { result: "42" },
        });
        await expect(
            host.stop(RENDERER_ID, { sessionId: "session-1" }),
        ).resolves.toEqual({
            ok: true,
            message: "Stopped debug session.",
        });
        await expect(host.openDebugger(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened debugger.",
        });

        expect(requests.map((request) => request.operation)).toEqual([
            "listAdapters",
            "start",
            "request",
            "stop",
            "openDebugger",
        ]);
        expect(requests[1]).toMatchObject({
            operation: "start",
            request: {
                adapterId: "node",
                program: "/workspace/index.ts",
                cwd: "/workspace",
                rootPath: "/workspace",
            },
        });
        expect(requests[2]).toMatchObject({
            operation: "request",
            request: {
                sessionId: "session-1",
                command: "evaluate",
                arguments: { expression: "42" },
            },
        });
    });

    it("rejects malformed requests before sending them", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createDebugHost({ sendToRenderer });

        await expect(
            host.start(RENDERER_ID, {
                adapterId: "browser",
                program: "/workspace/index.ts",
                cwd: "/workspace",
                args: [],
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Unsupported debugger adapter.",
            snapshot: null,
        });
        await expect(
            host.start(RENDERER_ID, {
                adapterId: "node",
                program: "",
                cwd: "/workspace",
                args: [],
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Debug program is required.",
            snapshot: null,
        });
        await expect(
            host.start(RENDERER_ID, {
                adapterId: "node",
                program: "/workspace/index.ts",
                cwd: "/workspace",
                args: [1],
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Debug args must be an array of strings.",
            snapshot: null,
        });
        await expect(
            host.start(RENDERER_ID, {
                adapterId: "node",
                program: "/workspace/index.ts",
                cwd: "/workspace",
                args: [],
                mode: "release",
            }),
        ).resolves.toMatchObject({
            ok: false,
            message: "Debug mode must be debug, test, or exec.",
        });
        await expect(
            host.start(RENDERER_ID, {
                adapterId: "node",
                program: "/workspace/index.ts",
                cwd: "/workspace",
                args: [],
                breakpoints: [{ filePath: "", lineNumber: 1 }],
            }),
        ).resolves.toMatchObject({
            ok: false,
            message: "Debug breakpoints must contain valid file paths and lines.",
        });
        await expect(
            host.request(RENDERER_ID, { sessionId: "session-1", command: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "Debug command is required.",
        });
        await expect(
            host.request(RENDERER_ID, {
                sessionId: "session-1",
                command: "threads",
                arguments: [],
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Debug command arguments must be an object.",
        });
        await expect(host.stop(RENDERER_ID, {})).resolves.toEqual({
            ok: false,
            message: "Debug session id is required.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns failure results without a renderer", async () => {
        const host = createDebugHost({ sendToRenderer: () => false });
        await expect(host.listAdapters(RENDERER_ID)).resolves.toEqual([]);
        await expect(
            host.start(RENDERER_ID, {
                adapterId: "node",
                program: "/workspace/index.ts",
                cwd: "/workspace",
                args: [],
            }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for debugging.",
            snapshot: null,
        });
        await expect(
            host.request(RENDERER_ID, {
                sessionId: "session-1",
                command: "threads",
            }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for debugging.",
        });
        await expect(
            host.stop(RENDERER_ID, { sessionId: "session-1" }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for debugging.",
        });
        await expect(host.openDebugger(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for debugging.",
        });
    });

    it("scopes session events by renderer and cleans up listeners", () => {
        const host = createDebugHost({ sendToRenderer: () => true });
        const eventListener = vi.fn();
        const otherListener = vi.fn();
        const nullListener = vi.fn();
        const first = host.onEvent(EXTENSION_ID, RENDERER_ID, eventListener);
        host.onEvent(OTHER_EXTENSION_ID, OTHER_RENDERER_ID, otherListener);
        host.onEvent(OTHER_EXTENSION_ID, null, nullListener);

        const snapshotEvent: DebugClientEvent = {
            type: "snapshot",
            snapshot: SNAPSHOT,
        };
        const closedEvent: DebugClientEvent = {
            type: "closed",
            sessionId: SNAPSHOT.sessionId,
        };
        host.handleEvent(RENDERER_ID, {
            event: "debug-event",
            payload: snapshotEvent,
        });
        host.handleEvent(RENDERER_ID, {
            event: "debug-event",
            payload: closedEvent,
        });

        expect(eventListener).toHaveBeenNthCalledWith(1, snapshotEvent);
        expect(eventListener).toHaveBeenNthCalledWith(2, closedEvent);
        expect(nullListener).toHaveBeenCalledWith(snapshotEvent);
        expect(otherListener).not.toHaveBeenCalled();

        first.dispose();
        host.handleEvent(RENDERER_ID, {
            event: "debug-event",
            payload: snapshotEvent,
        });
        expect(eventListener).toHaveBeenCalledTimes(2);
        expect(nullListener).toHaveBeenCalledTimes(3);

        host.handleEvent(RENDERER_ID, {
            event: "debug-event",
            payload: { type: "snapshot", snapshot: { ...SNAPSHOT, state: "bad" } },
        });
        expect(nullListener).toHaveBeenCalledTimes(3);

        host.releaseExtension(OTHER_EXTENSION_ID);
        host.handleEvent(OTHER_RENDERER_ID, {
            event: "debug-event",
            payload: snapshotEvent,
        });
        expect(otherListener).not.toHaveBeenCalled();
    });
});
