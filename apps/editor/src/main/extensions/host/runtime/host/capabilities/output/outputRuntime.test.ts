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
import type { OutputApiHostRequest } from "../../../../../../../shared/output/extensionApi/outputApi";
import {
    configureOutputHost,
    createOutputHost,
} from "../../../../../../extensions/api/output/host/outputHost";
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
const EXTENSION_ID = "axon.test.output.runtime";
const RENDERER_ID = 11;

const createTempDirectory = (prefix: string) => {
    const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempPaths.push(directoryPath);
    return directoryPath;
};

const createExtension = (extensionPath: string): ExtensionInfo => ({
    id: EXTENSION_ID,
    name: "Output Runtime Test",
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
    configureOutputHost(null);
    // runtimeHost loads extension entrypoints with CommonJS require because the
    // compiled Electron main process is CommonJS. Vitest runs ESM, so expose a
    // test-scoped require implementation for the fixture extension.
    vi.stubGlobal("require", createRequire(path.resolve("package.json")));
});

afterEach(async () => {
    await deactivateRuntimeExtension(EXTENSION_ID);
    configureOutputHost(null);
    vi.unstubAllGlobals();
    for (const directoryPath of tempPaths.splice(0)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
    }
});

describe("runtimeHost output capability", () => {
    it("pins the extension source and routes append, get, and open", async () => {
        const extensionPath = createTempDirectory("axon-extension-output-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.outputAppend", (request) => api.output.append(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.outputGet", (request) => api.output.get(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.outputOpen", () => api.output.open()),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: OutputApiHostRequest[] = [];
        const entries = [
            {
                id: 1,
                time: "12:00:00",
                level: "info" as const,
                source: EXTENSION_ID,
                message: "Indexed workspace.",
            },
        ];
        const outputHost = createOutputHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    outputHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result:
                            request.operation === "append"
                                ? {
                                      ok: true,
                                      message: "Appended output entry.",
                                  }
                                : request.operation === "get"
                                  ? {
                                        ok: true,
                                        message: "Read output entries.",
                                        entries,
                                    }
                                  : {
                                        ok: true,
                                        message: "Opened Output panel.",
                                    },
                    });
                });
                return true;
            },
        });
        configureOutputHost(outputHost);

        await activateRuntimeExtension(extension, null, RENDERER_ID);
        await expect(
            executeRuntimeCommand(
                "test.outputAppend",
                [{ message: "Indexed workspace.", level: "info" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Appended output entry.",
        });
        await expect(
            executeRuntimeCommand("test.outputGet", [{ limit: 10 }], RENDERER_ID),
        ).resolves.toEqual({
            ok: true,
            message: "Read output entries.",
            entries,
        });
        await expect(
            executeRuntimeCommand("test.outputOpen", [], RENDERER_ID),
        ).resolves.toEqual({
            ok: true,
            message: "Opened Output panel.",
        });
        expect(requests.map((request) => request.operation)).toEqual([
            "append",
            "get",
            "open",
        ]);
        expect(requests[0]).toMatchObject({
            operation: "append",
            extensionId: EXTENSION_ID,
            request: { message: "Indexed workspace.", level: "info" },
        });
    });
});
