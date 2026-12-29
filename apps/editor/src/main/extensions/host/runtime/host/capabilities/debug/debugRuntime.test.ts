/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import {
    emptyExtensionContributions,
    type ExtensionInfo,
} from "@axon/extension-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DebugApiHostRequest } from "../../../../../../../shared/debug/extensionApi/debugApi";
import {
    configureDebugHost,
    createDebugHost,
} from "../../../../../../debugger/api/host/debugHost";
import {
    activateRuntimeExtension,
    deactivateRuntimeExtension,
    executeRuntimeCommand,
} from "../../runtimeHost";

const electronMock = vi.hoisted(() => ({
    userDataPath: "",
}));

vi.mock("electron", () => ({
    app: {
        getPath: () => electronMock.userDataPath,
    },
}));

const tempPaths: string[] = [];
const EXTENSION_ID = "axon.test.debug.runtime";
const RENDERER_ID = 11;

const createTempDirectory = (prefix: string) => {
    const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempPaths.push(directoryPath);
    return directoryPath;
};

const createExtension = (extensionPath: string): ExtensionInfo => ({
    id: EXTENSION_ID,
    name: "Debug Runtime Test",
    publisher: "Axon",
    version: "1.0.0",
    description: "",
    repositoryUrl: null,
    homepageUrl: null,
    kind: "tool",
    source: "internal",
    path: extensionPath,
    main: "extension.js",
    enabled: true,
    builtin: true,
    categories: [],
    activationEvents: [],
    contributes: emptyExtensionContributions(),
    themes: [],
    iconThemes: [],
    errors: [],
    active: true,
    activatedEvents: [],
    lastActivatedAt: null,
    activationReason: "onCommand",
    hostKind: "isolated-process",
    lifecycle: "inactive",
    hasWebview: false,
});

beforeEach(() => {
    electronMock.userDataPath = createTempDirectory("axon-extension-state-");
    configureDebugHost(null);
    // runtimeHost loads extension entrypoints with CommonJS require because the
    // compiled Electron main process is CommonJS. Vitest runs ESM, so expose a
    // test-scoped require implementation for the fixture extension.
    vi.stubGlobal("require", createRequire(path.resolve("package.json")));
});

afterEach(async () => {
    await deactivateRuntimeExtension(EXTENSION_ID);
    configureDebugHost(null);
    delete (globalThis as { __debugEvents?: unknown }).__debugEvents;
    vi.unstubAllGlobals();
    for (const directoryPath of tempPaths.splice(0)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
    }
});

describe("runtimeHost debug capability", () => {
    it("routes debug operations through the debug host and delivers events", async () => {
        const extensionPath = createTempDirectory("axon-extension-debug-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  globalThis.__debugEvents = [];",
                "  context.subscriptions.push(",
                "    api.debug.onEvent((event) => globalThis.__debugEvents.push(event)),",
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.debugAdapters", () => api.debug.listAdapters()),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.debugStart", (request) => api.debug.start(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.debugRequest", (request) => api.debug.request(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.debugStop", (request) => api.debug.stop(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.debugOpen", () => api.debug.openDebugger()),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: DebugApiHostRequest[] = [];
        const adapter = {
            id: "node" as const,
            label: "Node.js",
            state: "installed" as const,
            version: "1.0.0",
            detail: "Managed js-debug adapter.",
        };
        const snapshot = {
            sessionId: "session-1",
            adapterId: "node" as const,
            state: "running" as const,
            threads: [],
            stackFrames: [],
            variables: [],
            breakpoints: [],
            currentThreadId: null,
            currentFrameId: null,
            console: [],
            error: null,
        };
        const debugHost = createDebugHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    debugHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result:
                            request.operation === "listAdapters"
                                ? {
                                      ok: true,
                                      message: "Listed debugger adapters.",
                                      adapters: [adapter],
                                  }
                                : request.operation === "start"
                                  ? {
                                        ok: true,
                                        message: "Started node debug session.",
                                        snapshot,
                                    }
                                  : request.operation === "request"
                                    ? {
                                          ok: true,
                                          message: "Debugger request completed.",
                                          body: { result: "42" },
                                      }
                                    : request.operation === "stop"
                                      ? {
                                            ok: true,
                                            message: "Stopped debug session.",
                                        }
                                      : {
                                            ok: true,
                                            message: "Opened debugger.",
                                        },
                    });
                });
                return true;
            },
        });
        configureDebugHost(debugHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        await expect(
            executeRuntimeCommand("test.debugAdapters", [], RENDERER_ID),
        ).resolves.toEqual([adapter]);
        await expect(
            executeRuntimeCommand(
                "test.debugStart",
                [
                    {
                        adapterId: "node",
                        program: "/workspace/index.ts",
                        cwd: "/workspace",
                        args: [],
                    },
                ],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Started node debug session.",
            snapshot,
        });
        await expect(
            executeRuntimeCommand(
                "test.debugRequest",
                [{ sessionId: "session-1", command: "evaluate" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Debugger request completed.",
            body: { result: "42" },
        });
        await expect(
            executeRuntimeCommand(
                "test.debugStop",
                [{ sessionId: "session-1" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Stopped debug session.",
        });
        await expect(
            executeRuntimeCommand("test.debugOpen", [], RENDERER_ID),
        ).resolves.toEqual({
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

        const event = { type: "closed" as const, sessionId: "session-1" };
        debugHost.handleEvent(RENDERER_ID, {
            event: "debug-event",
            payload: event,
        });
        debugHost.handleEvent(RENDERER_ID + 1, {
            event: "debug-event",
            payload: event,
        });
        expect(
            (globalThis as { __debugEvents?: unknown[] }).__debugEvents,
        ).toEqual([event]);
    });
});
