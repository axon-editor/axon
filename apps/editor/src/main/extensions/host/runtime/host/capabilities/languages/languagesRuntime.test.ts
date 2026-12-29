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
import type { LanguagesApiHostRequest } from "../../../../../../../shared/languages/extensionApi/languagesApi";
import {
    configureLanguagesHost,
    createLanguagesHost,
} from "../../../../../../lsp/api/host/languagesHost";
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
const EXTENSION_ID = "axon.test.languages.runtime";
const RENDERER_ID = 11;

const createTempDirectory = (prefix: string) => {
    const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempPaths.push(directoryPath);
    return directoryPath;
};

const createExtension = (extensionPath: string): ExtensionInfo => ({
    id: EXTENSION_ID,
    name: "Languages Runtime Test",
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
    configureLanguagesHost(null);
    // runtimeHost loads extension entrypoints with CommonJS require because the
    // compiled Electron main process is CommonJS. Vitest runs ESM, so expose a
    // test-scoped require implementation for the fixture extension.
    vi.stubGlobal("require", createRequire(path.resolve("package.json")));
});

afterEach(async () => {
    await deactivateRuntimeExtension(EXTENSION_ID);
    configureLanguagesHost(null);
    delete (globalThis as { __languageEvents?: unknown }).__languageEvents;
    vi.unstubAllGlobals();
    for (const directoryPath of tempPaths.splice(0)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
    }
});

describe("runtimeHost languages capability", () => {
    it("routes language operations through the languages host and delivers events", async () => {
        const extensionPath = createTempDirectory("axon-extension-languages-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  globalThis.__languageEvents = [];",
                "  context.subscriptions.push(",
                "    api.languages.onDiagnostics((event) => globalThis.__languageEvents.push({ kind: 'diagnostics', event })),",
                "  );",
                "  context.subscriptions.push(",
                "    api.languages.onLog((event) => globalThis.__languageEvents.push({ kind: 'log', event })),",
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.languageServers", (request) => api.languages.getServers(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.languageStart", (request) => api.languages.start(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.languageStop", (request) => api.languages.stop(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.languageRefresh", (request) => api.languages.refreshDiagnostics(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.languageTools", () => api.languages.listTools()),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.languageOpen", () => api.languages.openLanguageTools()),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: LanguagesApiHostRequest[] = [];
        const server = {
            id: "typescript",
            label: "TypeScript",
            languages: ["typescript"],
            status: "running" as const,
            available: true,
            relevant: true,
            running: true,
            startable: true,
            bundled: true,
            command: "node",
            detail: "Running from Axon's bundled server",
            installHint: "Bundled",
        };
        const tool = {
            id: "rust",
            label: "Rust Analyzer",
            languages: ["rust"],
            installed: true,
            supported: true,
            updateAvailable: false,
            requiredBy: [],
            missingDependencies: [],
            detail: "Installed",
        };
        const languagesHost = createLanguagesHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    languagesHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result:
                            request.operation === "getServers"
                                ? {
                                      ok: true,
                                      message: "Listed language servers.",
                                      servers: [server],
                                  }
                                : request.operation === "start"
                                  ? {
                                        ok: true,
                                        message: "Started language servers.",
                                        servers: [server],
                                    }
                                  : request.operation === "stop"
                                    ? {
                                          ok: true,
                                          message: "Stopped language servers.",
                                          servers: [server],
                                      }
                                    : request.operation === "refreshDiagnostics"
                                      ? {
                                            ok: true,
                                            message: "Refreshed diagnostics.",
                                            serverIds: ["typescript"],
                                        }
                                      : request.operation === "listTools"
                                        ? {
                                              ok: true,
                                              message: "Listed language tools.",
                                              tools: [tool],
                                          }
                                        : {
                                              ok: true,
                                              message: "Opened Language Tools.",
                                          },
                    });
                });
                return true;
            },
        });
        configureLanguagesHost(languagesHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        await expect(
            executeRuntimeCommand(
                "test.languageServers",
                [{ rootPath: "/workspace" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual([server]);
        await expect(
            executeRuntimeCommand(
                "test.languageStart",
                [{ rootPath: "/workspace" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Started language servers.",
            servers: [server],
        });
        await expect(
            executeRuntimeCommand(
                "test.languageStop",
                [{ rootPath: "/workspace" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Stopped language servers.",
            servers: [server],
        });
        await expect(
            executeRuntimeCommand(
                "test.languageRefresh",
                [{ rootPath: "/workspace" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Refreshed diagnostics.",
            serverIds: ["typescript"],
        });
        await expect(
            executeRuntimeCommand("test.languageTools", [], RENDERER_ID),
        ).resolves.toEqual([tool]);
        await expect(
            executeRuntimeCommand("test.languageOpen", [], RENDERER_ID),
        ).resolves.toEqual({
            ok: true,
            message: "Opened Language Tools.",
        });
        expect(requests.map((request) => request.operation)).toEqual([
            "getServers",
            "start",
            "stop",
            "refreshDiagnostics",
            "listTools",
            "openLanguageTools",
        ]);

        const diagnosticsEvent = {
            rootPath: "/workspace",
            filePath: "/workspace/index.ts",
            serverId: "typescript",
            diagnostics: [],
        };
        const logEvent = {
            rootPath: "/workspace",
            serverId: "typescript",
            level: "info" as const,
            message: "Indexed workspace.",
        };
        languagesHost.handleEvent(RENDERER_ID, {
            event: "diagnostics",
            payload: diagnosticsEvent,
        });
        languagesHost.handleEvent(RENDERER_ID + 1, {
            event: "diagnostics",
            payload: diagnosticsEvent,
        });
        languagesHost.handleEvent(RENDERER_ID, {
            event: "log",
            payload: logEvent,
        });
        languagesHost.handleEvent(RENDERER_ID + 1, {
            event: "log",
            payload: logEvent,
        });
        expect(
            (globalThis as { __languageEvents?: unknown[] })
                .__languageEvents,
        ).toEqual([
            { kind: "diagnostics", event: diagnosticsEvent },
            { kind: "log", event: logEvent },
        ]);
    });
});
