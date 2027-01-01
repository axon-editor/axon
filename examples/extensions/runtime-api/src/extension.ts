/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { AxonExtensionModule } from "@axon/extension-api" with { "resolution-mode": "import" };

const extension: AxonExtensionModule = {
    activate(context, api) {
        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.askAgent",
                (prompt) => {
                    const message =
                        typeof prompt === "string" && prompt.trim().length > 0
                            ? prompt
                            : "Summarize this workspace.";
                    // The host owns the chat surface and conversation state. The extension
                    // only supplies the prompt and receives serializable run metadata.
                    return api.agents.sendMessage({ prompt: message });
                },
            ),
        );

        context.subscriptions.push(
            api.agents.registerTool(
                {
                    name: "examples_echo",
                    title: "Echo",
                    description: "Echoes a string back to the host agent.",
                    parameters: {
                        text: { type: "string", description: "Text to echo." },
                    },
                    required: ["text"],
                },
                (call) => ({
                    ok: true,
                    result:
                        typeof call.arguments.text === "string"
                            ? call.arguments.text
                            : "",
                }),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.openTerminal",
                (cwd) => {
                    // Terminal sessions are host-owned. The extension supplies the profile
                    // and optional cwd, while Axon creates the tab, PTY, and websocket.
                    return api.terminals.createSession({
                        profileId: "examples.runtime.node",
                        cwd: typeof cwd === "string" ? cwd : undefined,
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.hello",
                async (value) => {
                    const requestedName =
                        typeof value === "string" ? value.trim() : "";
                    const name = requestedName || "Axon";

                    // Command results cross the extension-host boundary back to the
                    // workbench. Returning plain serializable data keeps that boundary
                    // deterministic; renderer objects, DOM nodes, and Electron handles
                    // would couple an extension to the host process that happens to run it.
                    return {
                        extensionId: context.extensionId,
                        message: `Hello, ${name}.`,
                    };
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.preview",
                (content) => {
                    const markdown =
                        typeof content === "string" && content.trim().length > 0
                            ? content
                            : "# Axon extension preview\n\nRendered by the host.";
                    // Preview rendering stays host-owned. The extension sends plain data
                    // and Axon opens the built-in markdown preview tab in response.
                    return api.previews.open({
                        kind: "markdown",
                        content: markdown,
                        title: "Extension API preview",
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand("examples.runtime.openTab", (path) => {
                if (typeof path !== "string" || path.trim().length === 0) {
                    return { ok: false, message: "No tab path was provided." };
                }
                // Tab operations are host-routed. The extension passes a path and Axon
                // resolves the workspace root, trust check, and layout mutation.
                return api.tabs.openFile({ path });
            }),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.workspaceRoots",
                () => api.workspace.getRoots(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.readWorkspaceFile",
                (path) => {
                    if (typeof path !== "string" || path.trim().length === 0) {
                        return {
                            ok: false,
                            message: "A workspace path is required.",
                        };
                    }
                    // The workspace host resolves relative paths against the active
                    // root and checks workspace trust before reading from disk.
                    return api.workspace.readFile({ path });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.writeWorkspaceFile",
                (path, content) => {
                    if (typeof path !== "string" || path.trim().length === 0) {
                        return {
                            ok: false,
                            message: "A workspace path is required.",
                        };
                    }
                    return api.workspace.writeFile({
                        path,
                        content: typeof content === "string" ? content : "",
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.searchWorkspace",
                (query) => {
                    if (
                        typeof query !== "string" ||
                        query.trim().length === 0
                    ) {
                        return {
                            ok: false,
                            message: "A search query is required.",
                            matches: [],
                        };
                    }
                    // Content search runs in axon-core through the workspace host.
                    // Extensions receive serializable match records only.
                    return api.workspace.search({ query });
                },
            ),
        );

        context.subscriptions.push(
            api.workspace.onDidChangeFiles((event) => {
                // Listeners only receive changes from the renderer window that
                // registered them, and dispose through context.subscriptions.
                void event.rootPath;
                void event.changes;
            }),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.gitStatus",
                (rootPath) => {
                    // Root paths are optional; omitting one uses the active
                    // workspace root through the renderer-scoped Git host.
                    return api.git.getStatus(
                        typeof rootPath === "string" && rootPath.trim()
                            ? { rootPath }
                            : undefined,
                    );
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.compareActiveGitFile",
                () => {
                    // With no filePath the host compares the active file-backed
                    // editor tab in the existing Git diff modal.
                    return api.git.openDiff();
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.readSetting",
                (key) => {
                    if (typeof key !== "string" || key.trim().length === 0) {
                        return {
                            ok: false,
                            message: "A settings key is required.",
                        };
                    }
                    // Settings reads use dotted key paths and flow through the
                    // renderer-scoped Settings host.
                    return api.settings.get({ key });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.setSetting",
                (key, value) => {
                    if (typeof key !== "string" || key.trim().length === 0) {
                        return {
                            ok: false,
                            message: "A settings key is required.",
                        };
                    }
                    return api.settings.set({ key, value });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.openSettings",
                () => api.settings.open(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand("examples.runtime.listTasks", () =>
                api.tasks.list(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.runTask",
                (taskId) => {
                    if (typeof taskId !== "string" || taskId.trim() === "") {
                        return {
                            ok: false,
                            message: "A task id is required.",
                        };
                    }
                    // Running goes through the host task runner, opens the
                    // Output panel, and returns the run id for later stop calls.
                    return api.tasks.run({ taskId: taskId.trim() });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.openTaskRunner",
                () => api.tasks.openTaskRunner(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand("examples.runtime.discoverTests", () =>
                api.testing.discover(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.runTests",
                (providerId) => {
                    if (
                        typeof providerId !== "string" ||
                        providerId.trim() === ""
                    ) {
                        return {
                            ok: false,
                            message: "A test provider id is required.",
                            runId: null,
                            provider: null,
                        };
                    }
                    // Test runs stay host-owned: the extension only supplies
                    // the discovered provider id, and Axon builds the command,
                    // opens Test Explorer, and returns the run id.
                    return api.testing.run({
                        providerId: providerId.trim(),
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.openTestExplorer",
                () => api.testing.openTestExplorer(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand("examples.runtime.debugAdapters", () =>
                api.debug.listAdapters(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.startDebug",
                (request) => {
                    if (
                        !request ||
                        typeof request !== "object" ||
                        Array.isArray(request)
                    ) {
                        return {
                            ok: false,
                            message: "A debug start request is required.",
                            snapshot: null,
                        };
                    }
                    // Axon validates adapter ids, trusted roots, and program or
                    // cwd containment before spawning a managed adapter.
                    return api.debug.start(
                        request as Parameters<typeof api.debug.start>[0],
                    );
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand("examples.runtime.openDebugger", () =>
                api.debug.openDebugger(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand("examples.runtime.languageServers", () =>
                api.languages.getServers(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.startLanguages",
                () => api.languages.start(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.openLanguageTools",
                () => api.languages.openLanguageTools(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand("examples.runtime.openWebview", () =>
                api.webview.open(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.setStorage",
                (key, value, scope) => {
                    if (typeof key !== "string" || key.trim() === "") {
                        return {
                            ok: false,
                            message: "A storage key is required.",
                        };
                    }
                    // Storage is JSON key-value data. Axon validates values and
                    // chooses the global or workspace-backed file.
                    return api.storage.set({
                        key: key.trim(),
                        value,
                        scope: scope === "workspace" ? "workspace" : "global",
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.getStorage",
                (key, scope) => {
                    if (typeof key !== "string" || key.trim() === "") {
                        return {
                            ok: false,
                            message: "A storage key is required.",
                            found: false,
                        };
                    }
                    return api.storage.get({
                        key: key.trim(),
                        scope: scope === "workspace" ? "workspace" : "global",
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.appendOutput",
                (message, level) => {
                    if (typeof message !== "string" || message.trim() === "") {
                        return {
                            ok: false,
                            message: "An output message is required.",
                        };
                    }
                    const allowedLevels = [
                        "info",
                        "success",
                        "warning",
                        "error",
                    ] as const;
                    const outputLevel = allowedLevels.find(
                        (candidate) => candidate === level,
                    );
                    // Axon attributes the entry to this extension and keeps the
                    // shared Output panel bounded.
                    return api.output.append({
                        message: message.trim(),
                        level: outputLevel ?? "info",
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.openOutput",
                () => api.output.open(),
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.showToast",
                (message) => {
                    const text =
                        typeof message === "string" && message.trim().length > 0
                            ? message.trim()
                            : "Extension toast";
                    // Axon owns validation, timing, action routing, and the
                    // bottom-right workbench viewport.
                    return api.toasts.show({
                        level: "info",
                        title: "Runtime API Example",
                        message: text,
                        action: {
                            type: "openMarkdown",
                            label: "Open API docs",
                            url: "https://raw.githubusercontent.com/axon-editor/axon/main/docs/EXTENSION_API.md",
                            title: "Axon Extension API",
                        },
                    });
                },
            ),
        );

        context.subscriptions.push(
            api.commands.registerCommand(
                "examples.runtime.dismissToast",
                (id) => {
                    if (typeof id !== "string" || id.trim() === "") {
                        return {
                            ok: false,
                            message: "A toast id is required.",
                        };
                    }
                    return api.toasts.dismiss({ id: id.trim() });
                },
            ),
        );

        context.subscriptions.push(
            api.terminals.registerTerminalProfile("examples.runtime.node", {
                createProfile() {
                    return {
                        command: "node",
                        args: ["--interactive"],
                        env: { AXON_EXTENSION_EXAMPLE: "1" },
                    };
                },
            }),
        );

        context.subscriptions.push(
            api.debug.registerDebugProvider("examples.node", {
                resolveConfiguration(configuration) {
                    // A provider should preserve user fields it does not own. Adding
                    // defaults through object spread prevents future launch attributes
                    // from being silently discarded by an older extension.
                    return {
                        request: "launch",
                        ...configuration,
                        type: "examples.node",
                    };
                },
            }),
        );

        context.subscriptions.push(
            api.workspace.registerWorkspaceIndexProvider(
                "examples.runtime.index",
                {
                    async indexWorkspace(request) {
                        // Workspace indexers can outlive the view that requested them. A
                        // real provider must observe the supplied AbortSignal before and
                        // during expensive work so closing a workspace does not leave a
                        // stale scan consuming CPU in the extension host.
                        if (request.signal?.aborted) return;
                        void request.workspacePath;
                    },
                },
            ),
        );
    },
};

export = extension;
