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
import type { WebviewApiHostRequest } from "../../../../../../../shared/webview/extensionApi/webviewApi";
import {
    configureWebviewHost,
    createWebviewHost,
} from "../../../../../../extensions/api/webview/host/webviewHost";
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
const EXTENSION_ID = "axon.test.webview.runtime";
const RENDERER_ID = 11;

const createTempDirectory = (prefix: string) => {
    const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempPaths.push(directoryPath);
    return directoryPath;
};

const createExtension = (extensionPath: string): ExtensionInfo => ({
    id: EXTENSION_ID,
    name: "Webview Runtime Test",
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
    hasWebview: true,
});

beforeEach(() => {
    electronMock.userDataPath = createTempDirectory("axon-extension-state-");
    configureWebviewHost(null);
    // runtimeHost loads extension entrypoints with CommonJS require because the
    // compiled Electron main process is CommonJS. Vitest runs ESM, so expose a
    // test-scoped require implementation for the fixture extension.
    vi.stubGlobal("require", createRequire(path.resolve("package.json")));
});

afterEach(async () => {
    await deactivateRuntimeExtension(EXTENSION_ID);
    configureWebviewHost(null);
    vi.unstubAllGlobals();
    for (const directoryPath of tempPaths.splice(0)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
    }
});

describe("runtimeHost webview capability", () => {
    it("opens only the calling extension's own webview", async () => {
        const extensionPath = createTempDirectory("axon-extension-webview-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.openWebview", () => api.webview.open()),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: WebviewApiHostRequest[] = [];
        const webviewHost = createWebviewHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    webviewHost.handleResult(rendererId, {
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
        configureWebviewHost(webviewHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        await expect(
            executeRuntimeCommand("test.openWebview", [], RENDERER_ID),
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
});
