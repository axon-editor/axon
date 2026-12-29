/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import type {
    DebugClientEvent,
    DebugSessionSnapshot,
    DebuggerAdapterStatus,
} from "@axon/debug-api";
import type {
    DebugApiHostRequest,
    DebugApiHostResult,
} from "@axon-editor/shared/debug/extensionApi/debugApi";
import { useDebugApiHost } from "./useDebugApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const ROOTS = [{ path: "/workspace" }];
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
    threads: [],
    stackFrames: [],
    variables: [],
    breakpoints: [],
    currentThreadId: null,
    currentFrameId: null,
    console: [],
    error: null,
};

interface HarnessProps {
    folderPath?: string | null;
    setDebuggerOpen?: (open: boolean) => void;
    workspaceTrusted?: boolean;
}

const Harness = ({
    folderPath = "/workspace",
    setDebuggerOpen = () => undefined,
    workspaceTrusted = true,
}: HarnessProps) => {
    useDebugApiHost({
        folderPath,
        setDebuggerOpen,
        workspaceRoots: ROOTS,
        workspaceTrusted,
    });
    return null;
};

describe("useDebugApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: DebugApiHostRequest) => void) | null;
    let debuggerListener: ((event: DebugClientEvent) => void) | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let reportEvent: ReturnType<typeof vi.fn>;
    let listDebuggerAdapters: ReturnType<typeof vi.fn>;
    let startDebuggerSession: ReturnType<typeof vi.fn>;
    let requestDebugger: ReturnType<typeof vi.fn>;
    let stopDebuggerSession: ReturnType<typeof vi.fn>;
    let originalAxon: unknown;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        originalAxon = window.axon;
        listener = null;
        debuggerListener = null;
        reportResult = vi.fn();
        reportEvent = vi.fn();
        listDebuggerAdapters = vi.fn(async () => [ADAPTER]);
        startDebuggerSession = vi.fn(async () => SNAPSHOT);
        requestDebugger = vi.fn(async () => ({
            success: true,
            body: { result: "42" },
        }));
        stopDebuggerSession = vi.fn(async (sessionId: string) => {
            return sessionId === "session-1";
        });
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onDebugApiRequest: (
                    callback: (request: DebugApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportDebugApiResult: reportResult,
                reportDebugApiEvent: reportEvent,
                onDebuggerEvent: (
                    callback: (event: DebugClientEvent) => void,
                ) => {
                    debuggerListener = callback;
                    return () => {
                        debuggerListener = null;
                    };
                },
                listDebuggerAdapters,
                startDebuggerSession,
                requestDebugger,
                stopDebuggerSession,
            },
        });
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: originalAxon,
        });
    });

    const sendRequest = async (request: DebugApiHostRequest) => {
        if (!listener) throw new Error("Expected a debug API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | DebugApiHostResult
            | undefined;
    };

    it("lists adapters and starts sessions with contained paths", async () => {
        const setDebuggerOpen = vi.fn();
        act(() =>
            root.render(<Harness setDebuggerOpen={setDebuggerOpen} />),
        );

        await sendRequest({
            requestId: "list-1",
            operation: "listAdapters",
        });
        expect(listDebuggerAdapters).toHaveBeenCalledTimes(1);
        expect(reportResult).toHaveBeenLastCalledWith("list-1", {
            ok: true,
            message: "Listed debugger adapters.",
            adapters: [ADAPTER],
        });

        await sendRequest({
            requestId: "start-1",
            operation: "start",
            request: {
                adapterId: "node",
                program: "src/index.ts",
                cwd: "/workspace",
                args: ["--inspect"],
                breakpoints: [{ filePath: "src/index.ts", lineNumber: 3 }],
            },
        });
        expect(setDebuggerOpen).toHaveBeenCalledWith(true);
        expect(startDebuggerSession).toHaveBeenCalledWith({
            adapterId: "node",
            program: "/workspace/src/index.ts",
            cwd: "/workspace",
            args: ["--inspect"],
            mode: undefined,
            buildFlags: undefined,
            env: undefined,
            stopOnEntry: undefined,
            breakpoints: [
                { filePath: "/workspace/src/index.ts", lineNumber: 3 },
            ],
        });
        expect(reportResult).toHaveBeenLastCalledWith("start-1", {
            ok: true,
            message: "Started node debug session.",
            snapshot: SNAPSHOT,
        });
    });

    it("forwards DAP requests, stops by id, and opens the modal", async () => {
        const setDebuggerOpen = vi.fn();
        act(() =>
            root.render(<Harness setDebuggerOpen={setDebuggerOpen} />),
        );

        await sendRequest({
            requestId: "request-1",
            operation: "request",
            request: {
                sessionId: "session-1",
                command: "evaluate",
                arguments: { expression: "6 * 7" },
            },
        });
        expect(requestDebugger).toHaveBeenCalledWith(
            "session-1",
            "evaluate",
            { expression: "6 * 7" },
        );
        expect(reportResult).toHaveBeenLastCalledWith("request-1", {
            ok: true,
            message: "Debugger request completed.",
            body: { result: "42" },
        });

        requestDebugger.mockResolvedValueOnce({
            success: false,
            message: "Frame not found.",
        });
        await sendRequest({
            requestId: "request-2",
            operation: "request",
            request: { sessionId: "session-1", command: "evaluate" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("request-2", {
            ok: false,
            message: "Frame not found.",
        });

        await sendRequest({
            requestId: "stop-1",
            operation: "stop",
            request: { sessionId: "session-1" },
        });
        expect(stopDebuggerSession).toHaveBeenCalledWith("session-1");
        expect(reportResult).toHaveBeenLastCalledWith("stop-1", {
            ok: true,
            message: "Stopped debug session.",
        });

        await sendRequest({
            requestId: "stop-2",
            operation: "stop",
            request: { sessionId: "missing" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("stop-2", {
            ok: false,
            message: "No active debug session matches that id.",
        });

        await sendRequest({
            requestId: "open-1",
            operation: "openDebugger",
        });
        expect(setDebuggerOpen).toHaveBeenLastCalledWith(true);
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: true,
            message: "Opened debugger.",
        });
    });

    it("forwards snapshot and close events", () => {
        act(() => root.render(<Harness />));
        const snapshotEvent: DebugClientEvent = {
            type: "snapshot",
            snapshot: SNAPSHOT,
        };
        const closedEvent: DebugClientEvent = {
            type: "closed",
            sessionId: "session-1",
        };
        debuggerListener?.(snapshotEvent);
        debuggerListener?.(closedEvent);
        expect(reportEvent).toHaveBeenNthCalledWith(1, {
            event: "debug-event",
            payload: snapshotEvent,
        });
        expect(reportEvent).toHaveBeenNthCalledWith(2, {
            event: "debug-event",
            payload: closedEvent,
        });
    });

    it("rejects untrusted workspaces and out-of-root launch paths", async () => {
        act(() => root.render(<Harness workspaceTrusted={false} />));
        await sendRequest({
            requestId: "untrusted-1",
            operation: "listAdapters",
        });
        expect(reportResult).toHaveBeenLastCalledWith("untrusted-1", {
            ok: false,
            message: "The debugger is disabled until this workspace is trusted.",
        });

        act(() => root.render(<Harness />));
        await sendRequest({
            requestId: "outside-1",
            operation: "start",
            request: {
                adapterId: "node",
                program: "/workspace-other/index.ts",
                cwd: "/workspace",
                args: [],
            },
        });
        expect(startDebuggerSession).not.toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith("outside-1", {
            ok: false,
            message: "Debug program must stay inside the selected workspace root.",
        });

        await sendRequest({
            requestId: "breakpoint-1",
            operation: "start",
            request: {
                adapterId: "node",
                program: "index.ts",
                cwd: "/workspace",
                args: [],
                breakpoints: [
                    { filePath: "../outside.ts", lineNumber: 2 },
                ],
            },
        });
        expect(startDebuggerSession).not.toHaveBeenCalled();
        expect(reportResult).toHaveBeenLastCalledWith("breakpoint-1", {
            ok: false,
            message:
                "Debug breakpoint path cannot contain parent directory segments.",
        });
    });
});
