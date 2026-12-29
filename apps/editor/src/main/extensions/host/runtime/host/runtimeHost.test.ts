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
import type { ExtensionPreviewOpenEvent } from "../../../../../shared/extensions/preview";
import type { TabsHostRequest } from "../../../../../shared/tabs/tabs";
import type { TerminalApiHostRequest } from "../../../../../shared/terminal/terminalApi";
import type { AgentApiHostRequest } from "../../../../../shared/agent/agentApi";
import type { WorkspaceApiHostRequest } from "../../../../../shared/workspace/extensionApi/workspaceApi";
import type { GitApiHostRequest } from "../../../../../shared/git/extensionApi/gitApi";
import type { SettingsApiHostRequest } from "../../../../../shared/core/extensionApi/settingsApi";
import type { TasksApiHostRequest } from "../../../../../shared/tasks/extensionApi/tasksApi";
import type { TestingApiHostRequest } from "../../../../../shared/testing/extensionApi/testingApi";
import {
    configureExtensionPreviewHost,
    createExtensionPreviewHost,
} from "../../preview/previewHost";
import {
    configureTabsHost,
    createTabsHost,
} from "../../../../tabs/host/tabsHost";
import {
    configureTerminalHost,
    createTerminalHost,
} from "../../../../terminal/api/host/terminalHost";
import {
    configureAgentHost,
    createAgentHost,
} from "../../../../agent/api/host/agentHost";
import {
    configureWorkspaceHost,
    createWorkspaceHost,
} from "../../../../workspace/api/host/workspaceHost";
import { configureGitHost, createGitHost } from "../../../../git/api/host/gitHost";
import {
    configureSettingsHost,
    createSettingsHost,
} from "../../../../settings/api/host/settingsHost";
import {
    configureTasksHost,
    createTasksHost,
} from "../../../../tasks/api/host/tasksHost";
import {
    configureTestingHost,
    createTestingHost,
} from "../../../../tests/api/host/testingHost";
import {
    activateRuntimeExtension,
    deactivateRuntimeExtension,
    executeRuntimeCommand,
} from "./runtimeHost";

const electronMock = vi.hoisted(() => ({
    userDataPath: "",
}));

vi.mock("electron", () => ({
    app: {
        getPath: () => electronMock.userDataPath,
    },
}));

const tempPaths: string[] = [];
const EXTENSION_ID = "axon.test.preview";
const RENDERER_ID = 11;

const createTempDirectory = (prefix: string) => {
    const directoryPath = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempPaths.push(directoryPath);
    return directoryPath;
};

const createExtension = (extensionPath: string): ExtensionInfo => {
    return {
        id: EXTENSION_ID,
        name: "Preview Test",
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
    };
};

beforeEach(() => {
    electronMock.userDataPath = createTempDirectory("axon-extension-state-");
    configureExtensionPreviewHost(null);
    configureTabsHost(null);
    configureTerminalHost(null);
    configureAgentHost(null);
    configureWorkspaceHost(null);
    configureGitHost(null);
    configureSettingsHost(null);
    configureTasksHost(null);
    configureTestingHost(null);
    // runtimeHost loads extension entrypoints with CommonJS require because the
    // compiled Electron main process is CommonJS. Vitest runs ESM, so expose a
    // test-scoped require implementation for the fixture extension.
    vi.stubGlobal("require", createRequire(path.resolve("package.json")));
});

afterEach(async () => {
    // Always deactivate the fixture extension so a failed assertion cannot leave
    // its command handler registered for the next test.
    await deactivateRuntimeExtension(EXTENSION_ID);
    configureExtensionPreviewHost(null);
    configureTabsHost(null);
    configureTerminalHost(null);
    configureAgentHost(null);
    configureWorkspaceHost(null);
    configureGitHost(null);
    configureSettingsHost(null);
    configureTasksHost(null);
    configureTestingHost(null);
    delete (globalThis as { __workspaceEvents?: unknown }).__workspaceEvents;
    delete (globalThis as { __settingsEvents?: unknown }).__settingsEvents;
    delete (globalThis as { __taskEvents?: unknown }).__taskEvents;
    delete (globalThis as { __testEvents?: unknown }).__testEvents;
    vi.unstubAllGlobals();
    for (const directoryPath of tempPaths.splice(0)) {
        fs.rmSync(directoryPath, { recursive: true, force: true });
    }
});

describe("runtime extension previews", () => {
    it("routes preview requests to the renderer that invoked the command", async () => {
        const extensionPath = createTempDirectory("axon-extension-source-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.preview", (request) => api.previews.open(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const sent: {
            rendererId: number | null;
            event: ExtensionPreviewOpenEvent | null;
        } = { rendererId: null, event: null };
        const host = createExtensionPreviewHost({
            sendToRenderer: (rendererId, event) => {
                sent.rendererId = rendererId;
                sent.event = event;
                // The renderer acknowledgement is asynchronous in the real app, so
                // queue the result after the host has already returned the pending
                // promise to the extension command.
                queueMicrotask(() => {
                    host.handleResult(rendererId, {
                        requestId: event.requestId,
                        result: {
                            ok: true,
                            message: "Mounted markdown preview.",
                            previewId: event.previewId,
                        },
                    });
                });
                return true;
            },
        });
        configureExtensionPreviewHost(host);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        const result = await executeRuntimeCommand(
            "test.preview",
            [{ kind: "markdown", content: "# Hosted preview" }],
            RENDERER_ID,
        );

        expect(sent.rendererId).toBe(RENDERER_ID);
        expect(sent.event?.request).toEqual({
            kind: "markdown",
            content: "# Hosted preview",
            filePath: undefined,
            folderPath: undefined,
            title: undefined,
        });
        expect(result).toEqual({
            ok: true,
            message: "Mounted markdown preview.",
            previewId: sent.event?.previewId,
        });
    });

    it("routes tab requests through the tabs host with the same renderer id", async () => {
        const extensionPath = createTempDirectory("axon-extension-tabs-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.tab", (request) => api.tabs.openFile(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const sent: {
            rendererId: number | null;
            request: TabsHostRequest | null;
        } = { rendererId: null, request: null };
        const tabsHost = createTabsHost({
            sendToRenderer: (rendererId, request) => {
                sent.rendererId = rendererId;
                sent.request = request;
                queueMicrotask(() => {
                    tabsHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result: {
                            ok: true,
                            message: "Opened tab.",
                            tab: {
                                path: "/workspace/src/app.ts",
                                filePath: "/workspace/src/app.ts",
                                title: "app.ts",
                                tooltip: "/workspace/src/app.ts",
                                active: true,
                                virtual: false,
                                fileBacked: true,
                                pinned: false,
                            },
                        },
                    });
                });
                return true;
            },
        });
        configureTabsHost(tabsHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        const result = await executeRuntimeCommand(
            "test.tab",
            [{ path: "src/app.ts" }],
            RENDERER_ID,
        );

        expect(sent.rendererId).toBe(RENDERER_ID);
        expect(sent.request).toMatchObject({
            operation: "openFile",
            request: { path: "src/app.ts" },
        });
        expect(result).toEqual({
            ok: true,
            message: "Opened tab.",
            tab: expect.objectContaining({
                path: "/workspace/src/app.ts",
                title: "app.ts",
            }),
        });
    });

    it("routes terminal session requests through the terminal host", async () => {
        const extensionPath = createTempDirectory("axon-extension-terminal-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.terminal", (request) => api.terminals.createSession(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const sent: {
            rendererId: number | null;
            request: TerminalApiHostRequest | null;
        } = { rendererId: null, request: null };
        const terminalHost = createTerminalHost({
            sendToRenderer: (rendererId, request) => {
                sent.rendererId = rendererId;
                sent.request = request;
                queueMicrotask(() => {
                    terminalHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result: {
                            ok: true,
                            message: "Created terminal.",
                            session: {
                                id: "terminal-1",
                                title: "workspace",
                                cwd: "/workspace",
                            },
                        },
                    });
                });
                return true;
            },
        });
        configureTerminalHost(terminalHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        const result = await executeRuntimeCommand(
            "test.terminal",
            [{ cwd: "/workspace" }],
            RENDERER_ID,
        );

        expect(sent.rendererId).toBe(RENDERER_ID);
        expect(sent.request).toMatchObject({
            operation: "createSession",
            payload: { extensionId: EXTENSION_ID, cwd: "/workspace" },
        });
        expect(result).toEqual({
            ok: true,
            message: "Created terminal.",
            session: {
                id: "terminal-1",
                title: "workspace",
                cwd: "/workspace",
            },
        });
    });

    it("routes agent message requests through the agent host", async () => {
        const extensionPath = createTempDirectory("axon-extension-agent-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.agent", (request) => api.agents.sendMessage(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const sent: {
            rendererId: number | null;
            request: AgentApiHostRequest | null;
        } = { rendererId: null, request: null };
        const agentHost = createAgentHost({
            sendToRenderer: (rendererId, request) => {
                sent.rendererId = rendererId;
                sent.request = request;
                queueMicrotask(() => {
                    agentHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result: {
                            ok: true,
                            message: "Started agent run.",
                            conversationId: "conversation-1",
                            runId: "run-1",
                        },
                    });
                });
                return true;
            },
            listAgents: async () => [],
        });
        configureAgentHost(agentHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        const result = await executeRuntimeCommand(
            "test.agent",
            [{ prompt: "Explain this file" }],
            RENDERER_ID,
        );

        expect(sent.rendererId).toBe(RENDERER_ID);
        expect(sent.request).toMatchObject({
            operation: "sendMessage",
            extensionId: EXTENSION_ID,
            request: { prompt: "Explain this file" },
        });
        expect(result).toEqual({
            ok: true,
            message: "Started agent run.",
            conversationId: "conversation-1",
            runId: "run-1",
        });
    });

    it("routes workspace requests and scopes change subscriptions to the renderer", async () => {
        const extensionPath = createTempDirectory("axon-extension-workspace-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  globalThis.__workspaceEvents = [];",
                "  context.subscriptions.push(",
                "    api.workspace.onDidChangeFiles((event) => globalThis.__workspaceEvents.push(event)),",
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.workspace", (request) => api.workspace.readFile(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const sent: {
            rendererId: number | null;
            request: WorkspaceApiHostRequest | null;
        } = { rendererId: null, request: null };
        const workspaceHost = createWorkspaceHost({
            sendToRenderer: (rendererId, request) => {
                sent.rendererId = rendererId;
                sent.request = request;
                queueMicrotask(() => {
                    workspaceHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result: {
                            ok: true,
                            message: "Read /workspace/README.md.",
                            file: {
                                path: "/workspace/README.md",
                                relativePath: "README.md",
                                content: "# Workspace\n",
                                readOnly: false,
                                external: false,
                            },
                        },
                    });
                });
                return true;
            },
        });
        configureWorkspaceHost(workspaceHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        const result = await executeRuntimeCommand(
            "test.workspace",
            [{ path: "README.md" }],
            RENDERER_ID,
        );

        expect(sent.rendererId).toBe(RENDERER_ID);
        expect(sent.request).toMatchObject({
            operation: "readFile",
            request: { path: "README.md" },
        });
        expect(result).toEqual({
            ok: true,
            message: "Read /workspace/README.md.",
            file: {
                path: "/workspace/README.md",
                relativePath: "README.md",
                content: "# Workspace\n",
                readOnly: false,
                external: false,
            },
        });

        const event = {
            rootPath: "/workspace",
            changes: [
                {
                    path: "/workspace/README.md",
                    relativePath: "README.md",
                    kind: "change" as const,
                },
            ],
        };
        workspaceHost.handleEvent(RENDERER_ID, {
            event: "files-changed",
            payload: event,
        });
        workspaceHost.handleEvent(RENDERER_ID + 1, {
            event: "files-changed",
            payload: event,
        });
        expect(
            (globalThis as { __workspaceEvents?: unknown[] })
                .__workspaceEvents,
        ).toEqual([event]);
    });

    it("routes Git queries and UI opens through the Git host", async () => {
        const extensionPath = createTempDirectory("axon-extension-git-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.gitStatus", (request) => api.git.getStatus(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.gitOpenDiff", (request) => api.git.openDiff(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: GitApiHostRequest[] = [];
        const gitHost = createGitHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    gitHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result:
                            request.operation === "getStatus"
                                ? {
                                      ok: true,
                                      message: "Loaded status.",
                                      status: {
                                          isRepository: true,
                                          root: "/workspace",
                                          branch: "main",
                                          changes: [],
                                          ignoredPaths: [],
                                      },
                                  }
                                : {
                                      ok: true,
                                      message: "Opened diff.",
                                  },
                    });
                });
                return true;
            },
        });
        configureGitHost(gitHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        await expect(
            executeRuntimeCommand(
                "test.gitStatus",
                [{}],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            isRepository: true,
            root: "/workspace",
            branch: "main",
            changes: [],
            ignoredPaths: [],
        });
        await expect(
            executeRuntimeCommand(
                "test.gitOpenDiff",
                [{ filePath: "src/app.ts" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({ ok: true, message: "Opened diff." });
        expect(requests.map((request) => request.operation)).toEqual([
            "getStatus",
            "openDiff",
        ]);
        expect(requests[1]).toMatchObject({
            operation: "openDiff",
            request: { filePath: "src/app.ts" },
        });
    });

    it("routes settings reads and updates and delivers change events", async () => {
        const extensionPath = createTempDirectory("axon-extension-settings-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  globalThis.__settingsEvents = [];",
                "  context.subscriptions.push(",
                "    api.settings.onDidChange((settings, changedKeys) => globalThis.__settingsEvents.push({ settings, changedKeys })),",
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.settingsGet", (request) => api.settings.get(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.settingsSet", (request) => api.settings.set(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: SettingsApiHostRequest[] = [];
        const settingsHost = createSettingsHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    settingsHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result:
                            request.operation === "get"
                                ? {
                                      ok: true,
                                      message: "Loaded settings.",
                                      settings: {
                                          editor: { fontSize: 15 },
                                      },
                                  }
                                : {
                                      ok: true,
                                      message: "Updated.",
                                      settings: {
                                          editor: { fontSize: 16 },
                                      },
                                  },
                    });
                });
                return true;
            },
        });
        configureSettingsHost(settingsHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        const got = await executeRuntimeCommand(
            "test.settingsGet",
            [{}],
            RENDERER_ID,
        );
        expect(got).toMatchObject({
            ok: true,
            settings: { editor: { fontSize: 15 } },
        });
        const updated = await executeRuntimeCommand(
            "test.settingsSet",
            [{ key: "editor.fontSize", value: 16 }],
            RENDERER_ID,
        );
        expect(updated).toMatchObject({
            ok: true,
            settings: { editor: { fontSize: 16 } },
        });
        expect(requests.map((request) => request.operation)).toEqual([
            "get",
            "set",
        ]);

        const settings = {
            editor: { fontSize: 16 },
        };
        settingsHost.handleEvent(RENDERER_ID, {
            event: "settings-changed",
            payload: {
                rootPath: "/workspace",
                settings,
                changedKeys: ["editor.fontSize"],
            },
        });
        settingsHost.handleEvent(RENDERER_ID + 1, {
            event: "settings-changed",
            payload: {
                rootPath: "/workspace",
                settings,
                changedKeys: ["editor.fontSize"],
            },
        });
        expect(
            (globalThis as { __settingsEvents?: unknown[] }).__settingsEvents,
        ).toHaveLength(1);
    });

    it("routes tasks through the tasks host and delivers output events", async () => {
        const extensionPath = createTempDirectory("axon-extension-tasks-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  globalThis.__taskEvents = [];",
                "  context.subscriptions.push(",
                "    api.tasks.onOutput((event) => globalThis.__taskEvents.push(event)),",
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.tasksList", (request) => api.tasks.list(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.tasksRun", (request) => api.tasks.run(request)),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: TasksApiHostRequest[] = [];
        const tasksHost = createTasksHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    tasksHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result:
                            request.operation === "list"
                                ? {
                                      ok: true,
                                      message: "Listed tasks.",
                                      tasks: [
                                          {
                                              id: "npm:test",
                                              kind: "npm",
                                              label: "npm run test",
                                              detail: "Run tests",
                                          },
                                      ],
                                  }
                                : {
                                      ok: true,
                                      message: "Started task.",
                                      runId: "run-1",
                                      task: {
                                          id: "npm:test",
                                          kind: "npm",
                                          label: "npm run test",
                                          detail: "Run tests",
                                      },
                                  },
                    });
                });
                return true;
            },
        });
        configureTasksHost(tasksHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        await expect(
            executeRuntimeCommand("test.tasksList", [{}], RENDERER_ID),
        ).resolves.toEqual([
            {
                id: "npm:test",
                kind: "npm",
                label: "npm run test",
                detail: "Run tests",
            },
        ]);
        await expect(
            executeRuntimeCommand(
                "test.tasksRun",
                [{ taskId: "npm:test" }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Started task.",
            runId: "run-1",
            task: {
                id: "npm:test",
                kind: "npm",
                label: "npm run test",
                detail: "Run tests",
            },
        });
        expect(requests.map((request) => request.operation)).toEqual([
            "list",
            "run",
        ]);

        const event = {
            runId: "run-1",
            taskId: "npm:test",
            label: "npm run test",
            stream: "stdout" as const,
            line: "ok",
        };
        tasksHost.handleEvent(RENDERER_ID, {
            event: "task-output",
            payload: event,
        });
        tasksHost.handleEvent(RENDERER_ID + 1, {
            event: "task-output",
            payload: event,
        });
        expect(
            (globalThis as { __taskEvents?: unknown[] }).__taskEvents,
        ).toEqual([event]);
    });

    it("routes testing through the testing host and delivers output events", async () => {
        const extensionPath = createTempDirectory("axon-extension-testing-");
        fs.writeFileSync(
            path.join(extensionPath, "extension.js"),
            [
                "exports.activate = (context, api) => {",
                "  globalThis.__testEvents = [];",
                "  context.subscriptions.push(",
                "    api.testing.onOutput((event) => globalThis.__testEvents.push(event)),",
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.discover", (request) => api.testing.discover(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.run", (request) => api.testing.run(request)),',
                "  );",
                "  context.subscriptions.push(",
                '    api.commands.registerCommand("test.openExplorer", () => api.testing.openTestExplorer()),',
                "  );",
                "};",
            ].join("\n"),
        );
        const extension = createExtension(extensionPath);
        const requests: TestingApiHostRequest[] = [];
        const provider = {
            id: "npm:test:/workspace",
            kind: "npm" as const,
            label: "npm run test",
            detail: "node --test",
            rootPath: "/workspace",
            scriptName: "test",
        };
        const testingHost = createTestingHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                queueMicrotask(() => {
                    testingHost.handleResult(rendererId, {
                        requestId: request.requestId,
                        result:
                            request.operation === "discover"
                                ? {
                                      ok: true,
                                      message: "Discovered tests.",
                                      discovery: {
                                          ok: true,
                                          message: "Found 1 test provider.",
                                          providers: [provider],
                                          items: [
                                              {
                                                  id: provider.id,
                                                  providerId: provider.id,
                                                  label: "test",
                                                  detail: "node --test",
                                                  path: null,
                                                  kind: "script",
                                              },
                                          ],
                                      },
                                  }
                                : request.operation === "run"
                                  ? {
                                        ok: true,
                                        message: "Started tests.",
                                        run: {
                                            runId: "run-1",
                                            provider,
                                            label: "test",
                                            targetId: null,
                                        },
                                    }
                                  : {
                                        ok: true,
                                        message: "Opened Test Explorer.",
                                    },
                    });
                });
                return true;
            },
        });
        configureTestingHost(testingHost);

        await activateRuntimeExtension(extension, extensionPath, RENDERER_ID);
        await expect(
            executeRuntimeCommand("test.discover", [{}], RENDERER_ID),
        ).resolves.toMatchObject({
            ok: true,
            providers: [provider],
        });
        await expect(
            executeRuntimeCommand(
                "test.run",
                [{ providerId: provider.id, targetId: null }],
                RENDERER_ID,
            ),
        ).resolves.toEqual({
            ok: true,
            message: "Started tests.",
            runId: "run-1",
            provider,
            label: "test",
            targetId: null,
        });
        await expect(
            executeRuntimeCommand("test.openExplorer", [], RENDERER_ID),
        ).resolves.toEqual({
            ok: true,
            message: "Opened Test Explorer.",
        });
        expect(requests.map((request) => request.operation)).toEqual([
            "discover",
            "run",
            "openTestExplorer",
        ]);

        const event = {
            runId: "run-1",
            providerId: provider.id,
            label: "test",
            rootPath: "/workspace",
            stream: "stdout" as const,
            line: "ok",
        };
        testingHost.handleEvent(RENDERER_ID, {
            event: "test-output",
            payload: event,
        });
        testingHost.handleEvent(RENDERER_ID + 1, {
            event: "test-output",
            payload: event,
        });
        expect(
            (globalThis as { __testEvents?: unknown[] }).__testEvents,
        ).toEqual([event]);
    });
});
