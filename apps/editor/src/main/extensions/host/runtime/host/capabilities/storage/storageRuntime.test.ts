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
import {
    configureStorageHost,
    createStorageHost,
} from "../../../../../../extensions/api/storage/host/storageHost";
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
const EXTENSION_ID = "axon.test.storage.runtime";
const RENDERER_ID = 11;

const createTempDirectory = (prefix: string) => {
    const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempPaths.push(directoryPath);
    return directoryPath;
};

const createExtension = (extensionPath: string): ExtensionInfo => ({
    id: EXTENSION_ID,
    name: "Storage Runtime Test",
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
    configureStorageHost(null);
    // runtimeHost loads extension entrypoints with CommonJS require because the
    // compiled Electron main process is CommonJS. Vitest runs ESM, so expose a
    // test-scoped require implementation for the fixture extension.
    vi.stubGlobal("require", createRequire(path.resolve("package.json")));
});

afterEach(async () => {
    await deactivateRuntimeExtension(EXTENSION_ID);
    configureStorageHost(null);
    vi.unstubAllGlobals();
    for (const directoryPath of tempPaths.splice(0)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
    }
});

describe("runtimeHost storage capability", () => {
    it("persists global and workspace values with the invoked workspace", async () => {
        const extensionPath = createTempDirectory("axon-extension-storage-");
        const workspacePath = createTempDirectory("axon-workspace-storage-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.storageSet", (request) => api.storage.set(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.storageGet", (request) => api.storage.get(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.storageKeys", (request) => api.storage.keys(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.storageClear", (request) => api.storage.clear(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        configureStorageHost(
            createStorageHost({
                getUserDataPath: () => electronMock.userDataPath,
            }),
        );

        await activateRuntimeExtension(extension, workspacePath, RENDERER_ID);
        await expect(
            executeRuntimeCommand(
                "test.storageSet",
                [{ key: "global-key", scope: "global", value: "global" }],
                RENDERER_ID,
                workspacePath,
            ),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            executeRuntimeCommand(
                "test.storageSet",
                [{ key: "workspace-key", scope: "workspace", value: "local" }],
                RENDERER_ID,
                workspacePath,
            ),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            executeRuntimeCommand(
                "test.storageGet",
                [{ key: "workspace-key", scope: "workspace" }],
                RENDERER_ID,
                workspacePath,
            ),
        ).resolves.toMatchObject({ ok: true, found: true, value: "local" });
        await expect(
            executeRuntimeCommand(
                "test.storageKeys",
                [{ scope: "workspace" }],
                RENDERER_ID,
                workspacePath,
            ),
        ).resolves.toMatchObject({ ok: true, keys: ["workspace-key"] });

        await expect(
            executeRuntimeCommand(
                "test.storageGet",
                [{ key: "workspace-key", scope: "workspace" }],
                RENDERER_ID,
                null,
            ),
        ).resolves.toMatchObject({
            ok: false,
            message: "Open a workspace before using workspace storage.",
        });
        await expect(
            executeRuntimeCommand(
                "test.storageGet",
                [{ key: "global-key", scope: "global" }],
                RENDERER_ID,
                null,
            ),
        ).resolves.toMatchObject({ ok: true, found: true, value: "global" });
        await expect(
            executeRuntimeCommand(
                "test.storageClear",
                [{ scope: "workspace" }],
                RENDERER_ID,
                workspacePath,
            ),
        ).resolves.toMatchObject({ ok: true });
        await expect(
            executeRuntimeCommand(
                "test.storageGet",
                [{ key: "global-key", scope: "global" }],
                RENDERER_ID,
                workspacePath,
            ),
        ).resolves.toMatchObject({ ok: true, found: true, value: "global" });
    });
});
