/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    LanguageDiagnosticsEvent,
    LanguageLogEvent,
    LanguageServerStatus,
    LanguageToolStatus,
} from "@axon/languages-api";
import type {
    LanguagesApiHostRequest,
    LanguagesApiHostResult,
} from "../../../../shared/languages/extensionApi/languagesApi";
import { createLanguagesHost } from "./languagesHost";

const RENDERER_ID = 101;
const OTHER_RENDERER_ID = 102;
const EXTENSION_ID = "axon.test.languages";
const OTHER_EXTENSION_ID = "axon.other.languages";
const SERVER: LanguageServerStatus = {
    id: "typescript",
    label: "TypeScript",
    languages: ["typescript", "javascript"],
    status: "running",
    available: true,
    relevant: true,
    running: true,
    startable: true,
    bundled: true,
    command: "node",
    detail: "Running from Axon's bundled server",
    installHint: "Bundled",
};
const TOOL: LanguageToolStatus = {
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

const resultFor = (
    request: LanguagesApiHostRequest,
): LanguagesApiHostResult => {
    if (request.operation === "getServers") {
        return {
            ok: true,
            message: "Listed language servers.",
            servers: [SERVER],
        };
    }
    if (request.operation === "start") {
        return {
            ok: true,
            message: "Started language servers.",
            servers: [SERVER],
        };
    }
    if (request.operation === "stop") {
        return {
            ok: true,
            message: "Stopped language servers.",
            servers: [SERVER],
        };
    }
    if (request.operation === "refreshDiagnostics") {
        return {
            ok: true,
            message: "Refreshed diagnostics.",
            serverIds: ["typescript"],
        };
    }
    if (request.operation === "listTools") {
        return {
            ok: true,
            message: "Listed language tools.",
            tools: [TOOL],
        };
    }
    return { ok: true, message: "Opened Language Tools." };
};

const createRespondingHost = () => {
    const requests: LanguagesApiHostRequest[] = [];
    const host = createLanguagesHost({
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

describe("LanguagesHost", () => {
    it("routes server status, lifecycle, diagnostics, tools, and modal opens", async () => {
        const { host, requests } = createRespondingHost();

        await expect(
            host.getServers(RENDERER_ID, {
                rootPath: "/workspace",
                languageId: "typescript",
            }),
        ).resolves.toEqual([SERVER]);
        await expect(
            host.start(RENDERER_ID, {
                rootPath: "/workspace",
                languageId: "typescript",
            }),
        ).resolves.toEqual({
            ok: true,
            message: "Started language servers.",
            servers: [SERVER],
        });
        await expect(
            host.stop(RENDERER_ID, { rootPath: "/workspace" }),
        ).resolves.toEqual({
            ok: true,
            message: "Stopped language servers.",
            servers: [SERVER],
        });
        await expect(
            host.refreshDiagnostics(RENDERER_ID, { rootPath: "/workspace" }),
        ).resolves.toEqual({
            ok: true,
            message: "Refreshed diagnostics.",
            serverIds: ["typescript"],
        });
        await expect(host.listTools(RENDERER_ID)).resolves.toEqual([TOOL]);
        await expect(host.openLanguageTools(RENDERER_ID)).resolves.toEqual({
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
        expect(requests[0]).toMatchObject({
            operation: "getServers",
            request: { rootPath: "/workspace", languageId: "typescript" },
        });
        expect(requests[1]).toMatchObject({
            operation: "start",
            request: { rootPath: "/workspace", languageId: "typescript" },
        });
        expect(requests[2]).toMatchObject({
            operation: "stop",
            request: { rootPath: "/workspace" },
        });
        expect(requests[3]).toMatchObject({
            operation: "refreshDiagnostics",
            request: { rootPath: "/workspace" },
        });
    });

    it("rejects malformed requests before sending them", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createLanguagesHost({ sendToRenderer });

        await expect(
            host.getServers(RENDERER_ID, { rootPath: "" }),
        ).resolves.toEqual([]);
        await expect(
            host.start(RENDERER_ID, { languageId: "  " }),
        ).resolves.toEqual({
            ok: false,
            message: "Language id must be a non-empty string.",
            servers: [],
        });
        await expect(
            host.stop(RENDERER_ID, { rootPath: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "Languages root path must be a non-empty string.",
            servers: [],
        });
        await expect(
            host.refreshDiagnostics(RENDERER_ID, "workspace"),
        ).resolves.toEqual({
            ok: false,
            message: "A language diagnostics refresh request must be an object.",
            serverIds: [],
        });
        await expect(
            host.getServers(RENDERER_ID, "workspace"),
        ).resolves.toEqual([]);
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns failure results without a renderer", async () => {
        const host = createLanguagesHost({ sendToRenderer: () => false });
        await expect(host.getServers(RENDERER_ID)).resolves.toEqual([]);
        await expect(host.start(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for languages.",
            servers: [],
        });
        await expect(host.stop(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for languages.",
            servers: [],
        });
        await expect(host.refreshDiagnostics(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for languages.",
            serverIds: [],
        });
        await expect(host.listTools(RENDERER_ID)).resolves.toEqual([]);
        await expect(host.openLanguageTools(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for languages.",
        });
    });

    it("scopes diagnostics and log events by renderer and cleans up", () => {
        const host = createLanguagesHost({ sendToRenderer: () => true });
        const diagnosticsListener = vi.fn();
        const logListener = vi.fn();
        const otherDiagnostics = vi.fn();
        const nullLog = vi.fn();
        const firstDiagnostics = host.onDiagnostics(
            EXTENSION_ID,
            RENDERER_ID,
            diagnosticsListener,
        );
        host.onLog(EXTENSION_ID, RENDERER_ID, logListener);
        host.onDiagnostics(OTHER_EXTENSION_ID, OTHER_RENDERER_ID, otherDiagnostics);
        host.onLog(OTHER_EXTENSION_ID, null, nullLog);

        const diagnosticsEvent: LanguageDiagnosticsEvent = {
            rootPath: "/workspace",
            filePath: "/workspace/index.ts",
            serverId: "typescript",
            diagnostics: [
                {
                    id: "diag-1",
                    path: "/workspace/index.ts",
                    message: "Type error",
                    line: 3,
                    column: 1,
                    severity: "error",
                    source: "typescript",
                },
            ],
        };
        const logEvent: LanguageLogEvent = {
            rootPath: "/workspace",
            serverId: "typescript",
            level: "info",
            message: "Indexed workspace.",
        };
        host.handleEvent(RENDERER_ID, {
            event: "diagnostics",
            payload: diagnosticsEvent,
        });
        host.handleEvent(RENDERER_ID, {
            event: "log",
            payload: logEvent,
        });

        expect(diagnosticsListener).toHaveBeenCalledWith(diagnosticsEvent);
        expect(logListener).toHaveBeenCalledWith(logEvent);
        expect(nullLog).toHaveBeenCalledWith(logEvent);
        expect(otherDiagnostics).not.toHaveBeenCalled();

        firstDiagnostics.dispose();
        host.handleEvent(RENDERER_ID, {
            event: "diagnostics",
            payload: diagnosticsEvent,
        });
        expect(diagnosticsListener).toHaveBeenCalledTimes(1);

        host.handleEvent(RENDERER_ID, {
            event: "log",
            payload: { ...logEvent, level: "warning" },
        });
        expect(nullLog).toHaveBeenCalledTimes(1);

        host.releaseExtension(OTHER_EXTENSION_ID);
        host.handleEvent(OTHER_RENDERER_ID, {
            event: "diagnostics",
            payload: diagnosticsEvent,
        });
        expect(otherDiagnostics).not.toHaveBeenCalled();
    });
});
