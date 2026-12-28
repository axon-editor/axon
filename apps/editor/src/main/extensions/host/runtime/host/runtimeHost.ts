/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { AsyncLocalStorage } from "node:async_hooks";
import { app } from "electron";
import fs from "fs";
import path from "path";
import {
    type AxonExtensionApi,
    type AxonExtensionModule,
    type Disposable,
    type ExtensionInfo,
} from "@axon/extension-api";
import { resolveExtensionPath } from "../../../paths";
import { getExtensionPreviewHost } from "../../preview/previewHost";
import { getTabsHost } from "../../../../tabs/host/tabsHost";
import { getTerminalHost } from "../../../../terminal/api/host/terminalHost";
import { getAgentHost } from "../../../../agent/api/host/agentHost";
import { getWorkspaceHost } from "../../../../workspace/api/host/workspaceHost";
import { getGitHost } from "../../../../git/api/host/gitHost";
import {
    emptyGitActionResult,
    emptyGitBlameResult,
    emptyGitBranchListResult,
    emptyGitCommitDiffResult,
    emptyGitCommitResult,
    emptyGitConflictListResult,
    emptyGitDiffResult,
    emptyGitGraphResult,
    emptyGitHistoryResult,
    emptyGitStatusResult,
    emptyGitStashListResult,
    emptyGitWorktreeListResult,
} from "../../../../git/api/model/gitApiNormalizers";

interface ExtensionInvocationContext {
    rendererId: number | null;
}

// Capability requests are routed to the window that invoked the extension
// command. AsyncLocalStorage keeps that renderer id attached across awaited
// work, so two windows running commands at once cannot deliver previews or tab
// operations to each other.
const extensionInvocationContext =
    new AsyncLocalStorage<ExtensionInvocationContext>();

interface RuntimeCommandRegistration {
    extensionId: string;
    commandId: string;
    handler: (...args: unknown[]) => unknown | Promise<unknown>;
}

interface RuntimeExtensionRecord {
    extensionId: string;
    activated: boolean;
    activatedAt: string | null;
    commands: string[];
    views: string[];
    terminalProfiles: string[];
    debuggerProviders: string[];
    workspaceIndexProviders: string[];
    errors: string[];
    subscriptions: Disposable[];
    module?: AxonExtensionModule;
}

const runtimeRecords = new Map<string, RuntimeExtensionRecord>();
const commandHandlers = new Map<string, RuntimeCommandRegistration>();

function getRuntimeRecord(extensionId: string) {
    const existing = runtimeRecords.get(extensionId);
    if (existing) return existing;

    const record: RuntimeExtensionRecord = {
        extensionId,
        activated: false,
        activatedAt: null,
        commands: [],
        views: [],
        terminalProfiles: [],
        debuggerProviders: [],
        workspaceIndexProviders: [],
        errors: [],
        subscriptions: [],
    };
    runtimeRecords.set(extensionId, record);
    return record;
}

function createDisposable(onDispose: () => void): Disposable {
    let disposed = false;
    return {
        dispose() {
            if (disposed) return;
            disposed = true;
            onDispose();
        },
    };
}

function createRuntimeStoragePath(
    extension: ExtensionInfo,
    folderPath?: string | null,
) {
    const safeExtensionId = extension.id.replace(/[^a-z0-9._-]/gi, "-");
    const globalStoragePath = path.join(
        app.getPath("userData"),
        "extension-storage",
        safeExtensionId,
    );
    const workspaceStoragePath = folderPath
        ? path.join(folderPath, ".axon", "extension-storage", safeExtensionId)
        : null;

    fs.mkdirSync(globalStoragePath, { recursive: true });
    if (workspaceStoragePath) {
        fs.mkdirSync(workspaceStoragePath, { recursive: true });
    }

    return { globalStoragePath, workspaceStoragePath };
}

function createExtensionApi(record: RuntimeExtensionRecord): AxonExtensionApi {
    const currentRendererId = () =>
        extensionInvocationContext.getStore()?.rendererId ?? null;
    return {
        commands: {
            registerCommand(commandId, handler) {
                if (typeof commandId !== "string" || commandId.trim() === "") {
                    throw new Error("Command id is required.");
                }
                if (typeof handler !== "function") {
                    throw new Error(
                        `Command "${commandId}" must register a function.`,
                    );
                }

                commandHandlers.set(commandId, {
                    extensionId: record.extensionId,
                    commandId,
                    handler,
                });
                if (!record.commands.includes(commandId)) {
                    record.commands.push(commandId);
                }

                // Runtime command handlers live in the main process registry because
                // renderer code should never import arbitrary extension packages. The
                // disposable removes the handler from that registry when an extension is
                // deactivated later, preventing stale commands from surviving reloads
                // or enablement changes.
                return createDisposable(() => {
                    const current = commandHandlers.get(commandId);
                    if (current?.extensionId === record.extensionId) {
                        commandHandlers.delete(commandId);
                    }
                    record.commands = record.commands.filter(
                        (id) => id !== commandId,
                    );
                });
            },
            async executeCommand<T = unknown>(
                commandId: string,
                ...args: unknown[]
            ) {
                return executeRuntimeCommand(commandId, args) as Promise<T>;
            },
        },
        views: {
            registerSidebarView(viewId) {
                if (!record.views.includes(viewId)) record.views.push(viewId);
                return createDisposable(() => {
                    record.views = record.views.filter((id) => id !== viewId);
                });
            },
            registerPanelView(viewId) {
                if (!record.views.includes(viewId)) record.views.push(viewId);
                return createDisposable(() => {
                    record.views = record.views.filter((id) => id !== viewId);
                });
            },
        },
        terminals: {
            registerTerminalProfile(profileId, provider) {
                const terminalHost = getTerminalHost();
                if (!terminalHost) {
                    throw new Error("The terminal host is not configured.");
                }
                // The host stores the provider per extension, while the runtime record
                // still tracks ids for activation diagnostics and deactivation cleanup.
                const registration = terminalHost.registerProfile(
                    record.extensionId,
                    profileId,
                    provider,
                );
                if (!record.terminalProfiles.includes(profileId)) {
                    record.terminalProfiles.push(profileId);
                }
                return createDisposable(() => {
                    registration.dispose();
                    record.terminalProfiles = record.terminalProfiles.filter(
                        (id) => id !== profileId,
                    );
                });
            },
            async createSession(request) {
                const terminalHost = getTerminalHost();
                if (!terminalHost) {
                    return {
                        ok: false,
                        message: "The terminal host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return terminalHost.createSession(
                    record.extensionId,
                    rendererId,
                    request,
                );
            },
            async sendInput(sessionId, data) {
                const terminalHost = getTerminalHost();
                if (!terminalHost) {
                    return {
                        ok: false,
                        message: "The terminal host is not configured.",
                    };
                }
                return terminalHost.sendInput(
                    record.extensionId,
                    sessionId,
                    data,
                );
            },
            async resize(sessionId, cols, rows) {
                const terminalHost = getTerminalHost();
                if (!terminalHost) {
                    return {
                        ok: false,
                        message: "The terminal host is not configured.",
                    };
                }
                return terminalHost.resize(
                    record.extensionId,
                    sessionId,
                    cols,
                    rows,
                );
            },
            async killSession(sessionId) {
                const terminalHost = getTerminalHost();
                if (!terminalHost) {
                    return {
                        ok: false,
                        message: "The terminal host is not configured.",
                    };
                }
                return terminalHost.killSession(record.extensionId, sessionId);
            },
            async listSessions() {
                const terminalHost = getTerminalHost();
                if (!terminalHost) return [];
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return terminalHost.listSessions(
                    record.extensionId,
                    rendererId,
                );
            },
            onData(listener) {
                const terminalHost = getTerminalHost();
                if (!terminalHost) {
                    throw new Error("The terminal host is not configured.");
                }
                const subscription = terminalHost.onData(
                    record.extensionId,
                    listener,
                );
                return createDisposable(() => subscription.dispose());
            },
            onExit(listener) {
                const terminalHost = getTerminalHost();
                if (!terminalHost) {
                    throw new Error("The terminal host is not configured.");
                }
                const subscription = terminalHost.onExit(
                    record.extensionId,
                    listener,
                );
                return createDisposable(() => subscription.dispose());
            },
        },
        debug: {
            registerDebugProvider(debugType) {
                if (!record.debuggerProviders.includes(debugType)) {
                    record.debuggerProviders.push(debugType);
                }

                // Debug providers are still a contract surface in this pass, not a full
                // adapter runner. Tracking the provider here is still important because
                // it lets activation diagnostics prove which extension owns a debug type
                // before Axon starts launching adapters in a later isolated process.
                return createDisposable(() => {
                    record.debuggerProviders = record.debuggerProviders.filter(
                        (type) => type !== debugType,
                    );
                });
            },
        },
        workspace: {
            async getRoots() {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) return [];
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return workspaceHost.getRoots(rendererId);
            },
            async getActiveRoot() {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) return null;
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return workspaceHost.getActiveRoot(rendererId);
            },
            async readDirectory(request) {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) {
                    return {
                        ok: false,
                        message:
                            "The workspace host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return workspaceHost.readDirectory(rendererId, request);
            },
            async readFile(request) {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) {
                    return {
                        ok: false,
                        message:
                            "The workspace host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return workspaceHost.readFile(rendererId, request);
            },
            async writeFile(request) {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) {
                    return {
                        ok: false,
                        message:
                            "The workspace host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return workspaceHost.writeFile(rendererId, request);
            },
            async search(request) {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) {
                    return {
                        ok: false,
                        message:
                            "The workspace host is not configured.",
                        matches: [],
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return workspaceHost.search(rendererId, request);
            },
            async getIndex(request) {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) {
                    return {
                        ok: false,
                        message:
                            "The workspace host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return workspaceHost.getIndex(rendererId, request);
            },
            onDidChangeFiles(listener) {
                const workspaceHost = getWorkspaceHost();
                if (!workspaceHost) {
                    throw new Error("The workspace host is not configured.");
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                const subscription = workspaceHost.onFilesChanged(
                    record.extensionId,
                    rendererId,
                    listener,
                );
                return createDisposable(() => subscription.dispose());
            },
            registerWorkspaceIndexProvider(providerId, provider) {
                if (typeof providerId !== "string" || providerId.trim() === "") {
                    throw new Error("Workspace index provider id is required.");
                }
                if (!provider || typeof provider.indexWorkspace !== "function") {
                    throw new Error(
                        `Workspace index provider "${providerId}" must implement indexWorkspace().`,
                    );
                }
                if (!record.workspaceIndexProviders.includes(providerId)) {
                    record.workspaceIndexProviders.push(providerId);
                }

                // Workspace indexing can become very expensive if stale providers remain
                // registered after reloads. The disposable keeps this first provider
                // registry honest even before providers are allowed to execute indexing
                // work in their own sandbox.
                return createDisposable(() => {
                    record.workspaceIndexProviders =
                        record.workspaceIndexProviders.filter(
                            (id) => id !== providerId,
                        );
                });
            },
        },
        git: {
            async getStatus(request) {
                const gitHost = getGitHost();
                if (!gitHost) return emptyGitStatusResult();
                return gitHost.getStatus(currentRendererId(), request);
            },
            async getDiff(request) {
                const gitHost = getGitHost();
                if (!gitHost) return emptyGitDiffResult(request.filePath);
                return gitHost.getDiff(currentRendererId(), request);
            },
            async getFileBase(request) {
                const gitHost = getGitHost();
                if (!gitHost) return "";
                return gitHost.getFileBase(currentRendererId(), request);
            },
            async getBlame(request) {
                const gitHost = getGitHost();
                if (!gitHost) return emptyGitBlameResult();
                return gitHost.getBlame(currentRendererId(), request);
            },
            async getHistory(request) {
                const gitHost = getGitHost();
                if (!gitHost) return emptyGitHistoryResult();
                return gitHost.getHistory(currentRendererId(), request);
            },
            async getCommitDetail(request) {
                const gitHost = getGitHost();
                if (!gitHost) return null;
                return gitHost.getCommitDetail(currentRendererId(), request);
            },
            async getCommitDiff(request) {
                const gitHost = getGitHost();
                if (!gitHost) return emptyGitCommitDiffResult(request.hash);
                return gitHost.getCommitDiff(currentRendererId(), request);
            },
            async getGraph(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitGraphResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.getGraph(currentRendererId(), request);
            },
            async runAction(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.runAction(currentRendererId(), request);
            },
            async commit(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitCommitResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.commit(currentRendererId(), request);
            },
            async listBranches(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitBranchListResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.listBranches(currentRendererId(), request);
            },
            async runBranchAction(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.runBranchAction(currentRendererId(), request);
            },
            async listStashes(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitStashListResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.listStashes(currentRendererId(), request);
            },
            async runStashAction(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.runStashAction(currentRendererId(), request);
            },
            async listConflicts(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitConflictListResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.listConflicts(currentRendererId(), request);
            },
            async resolveConflict(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.resolveConflict(currentRendererId(), request);
            },
            async listWorktrees(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitWorktreeListResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.listWorktrees(currentRendererId(), request);
            },
            async runWorktreeAction(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.runWorktreeAction(currentRendererId(), request);
            },
            async openSourceControl() {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.openSourceControl(currentRendererId());
            },
            async openDiff(request) {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.openDiff(currentRendererId(), request);
            },
            async openGraph() {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.openGraph(currentRendererId());
            },
            async openHistory() {
                const gitHost = getGitHost();
                if (!gitHost) {
                    return emptyGitActionResult(
                        "The Git host is not configured.",
                    );
                }
                return gitHost.openHistory(currentRendererId());
            },
        },
        previews: {
            async open(request) {
                const previewHost = getExtensionPreviewHost();
                if (!previewHost) {
                    return {
                        ok: false,
                        message:
                            "The extension preview host is not configured.",
                    };
                }
                // The current invocation context carries the originating window. If an
                // extension opens a preview outside a renderer-triggered activation or
                // command, the host rejects it instead of guessing a window.
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return previewHost.open(rendererId, request);
            },
        },
        tabs: {
            async openFile(request) {
                const tabsHost = getTabsHost();
                if (!tabsHost) {
                    return {
                        ok: false,
                        message: "The tabs host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return tabsHost.openFile(rendererId, request);
            },
            async close(request) {
                const tabsHost = getTabsHost();
                if (!tabsHost) {
                    return {
                        ok: false,
                        message: "The tabs host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return tabsHost.close(rendererId, request);
            },
            async reveal(path) {
                const tabsHost = getTabsHost();
                if (!tabsHost) {
                    return {
                        ok: false,
                        message: "The tabs host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return tabsHost.reveal(rendererId, path);
            },
            async list() {
                const tabsHost = getTabsHost();
                if (!tabsHost) return [];
                // Query calls have no failure channel in the tabs contract, so a
                // missing host or renderer returns an empty list.
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return tabsHost.list(rendererId);
            },
            async getActive() {
                const tabsHost = getTabsHost();
                if (!tabsHost) return null;
                // Null is the contract value for no active tab and no reachable host.
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return tabsHost.getActive(rendererId);
            },
        },
        agents: {
            async listAgents() {
                const agentHost = getAgentHost();
                if (!agentHost) return [];
                // Agent metadata comes from extension contributions, so a missing host
                // behaves like an empty registry rather than failing discovery.
                return agentHost.listAgents();
            },
            async open(request) {
                const agentHost = getAgentHost();
                if (!agentHost) {
                    return {
                        ok: false,
                        message: "The agent host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return agentHost.open(record.extensionId, rendererId, request);
            },
            async sendMessage(request) {
                const agentHost = getAgentHost();
                if (!agentHost) {
                    return {
                        ok: false,
                        message: "The agent host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return agentHost.sendMessage(
                    record.extensionId,
                    rendererId,
                    request,
                );
            },
            async cancel(request) {
                const agentHost = getAgentHost();
                if (!agentHost) {
                    return {
                        ok: false,
                        message: "The agent host is not configured.",
                    };
                }
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return agentHost.cancel(
                    record.extensionId,
                    rendererId,
                    request,
                );
            },
            async listConversations() {
                const agentHost = getAgentHost();
                if (!agentHost) return [];
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return agentHost.listConversations(
                    record.extensionId,
                    rendererId,
                );
            },
            async getActiveConversation() {
                const agentHost = getAgentHost();
                if (!agentHost) return null;
                const rendererId =
                    extensionInvocationContext.getStore()?.rendererId ?? null;
                return agentHost.getActiveConversation(
                    record.extensionId,
                    rendererId,
                );
            },
            registerTool(definition, handler) {
                const agentHost = getAgentHost();
                if (!agentHost) {
                    throw new Error("The agent host is not configured.");
                }
                return agentHost.registerTool(
                    record.extensionId,
                    definition,
                    handler,
                );
            },
            onEvent(listener) {
                const agentHost = getAgentHost();
                if (!agentHost) {
                    throw new Error("The agent host is not configured.");
                }
                return agentHost.onEvent(record.extensionId, listener);
            },
        },
    };
}

function readExtensionModule(mainPath: string): AxonExtensionModule {
    // The first runtime host is intentionally in-process and CommonJS-based
    // because Axon's Electron main build is CommonJS today. This is not the final
    // sandbox, but it gives extension authors a real activate(context, api) path
    // now while keeping the future isolated-process boundary behind the same API.
    const loadedModule = require(mainPath) as AxonExtensionModule & {
        default?: AxonExtensionModule;
    };
    return loadedModule.default ?? loadedModule;
}

export function getRuntimeExtensionRecord(extensionId: string) {
    return runtimeRecords.get(extensionId) ?? null;
}

export async function activateRuntimeExtension(
    extension: ExtensionInfo,
    folderPath?: string | null,
    rendererId: number | null = null,
) {
    if (extension.hostKind !== "isolated-process") return;
    const record = getRuntimeRecord(extension.id);
    if (record.activated) return;

    try {
        if (extension.source !== "internal") {
            throw new Error(
                "Executable user and workspace extensions require the isolated process host before activation.",
            );
        }
        if (!extension.main) {
            throw new Error("Executable extension is missing a main entry.");
        }

        const mainPath = resolveExtensionPath(extension.path, extension.main);
        if (!fs.existsSync(mainPath)) {
            throw new Error(
                `Extension main file was not found: ${extension.main}`,
            );
        }

        const { globalStoragePath, workspaceStoragePath } =
            createRuntimeStoragePath(extension, folderPath);
        const context = {
            extensionId: extension.id,
            extensionPath: extension.path,
            globalStoragePath,
            workspaceStoragePath,
            subscriptions: record.subscriptions,
        };
        const extensionModule = readExtensionModule(mainPath);
        record.module = extensionModule;

        const api = createExtensionApi(record);
        // Activation can call previews.open or tabs.openFile before any command
        // runs, so the originating renderer must be available during activate too.
        const activated = await extensionInvocationContext.run(
            { rendererId },
            () => extensionModule.activate?.(context, api),
        );
        if (activated && typeof activated.dispose === "function") {
            record.subscriptions.push(activated);
        }

        record.activated = true;
        record.activatedAt = new Date().toISOString();
    } catch (err) {
        const message =
            err instanceof Error ? err.message : "Extension activation failed.";
        record.errors = [...record.errors, message];
        throw new Error(message);
    }
}

export async function deactivateRuntimeExtension(extensionId: string) {
    const record = runtimeRecords.get(extensionId);
    if (!record) return;

    const errors: string[] = [];
    try {
        await record.module?.deactivate?.();
    } catch (err) {
        errors.push(
            err instanceof Error
                ? err.message
                : "Extension deactivation failed.",
        );
    }

    for (const disposable of [...record.subscriptions]) {
        try {
            disposable.dispose();
        } catch (err) {
            errors.push(
                err instanceof Error
                    ? err.message
                    : "Extension disposable failed.",
            );
        }
    }

    for (const [commandId, registration] of commandHandlers) {
        if (registration.extensionId === extensionId) {
            commandHandlers.delete(commandId);
        }
    }

    // Drop terminal profile providers, agent tools, and event listeners even if
    // the extension forgot to dispose its own subscriptions before deactivation.
    getTerminalHost()?.releaseExtension(extensionId);
    getAgentHost()?.releaseExtension(extensionId);
    getWorkspaceHost()?.releaseExtension(extensionId);

    runtimeRecords.set(extensionId, {
        extensionId,
        activated: false,
        activatedAt: null,
        commands: [],
        views: [],
        terminalProfiles: [],
        debuggerProviders: [],
        workspaceIndexProviders: [],
        errors: [...record.errors, ...errors],
        subscriptions: [],
    });
}

export async function executeRuntimeCommand(
    commandId: string,
    args: unknown[] = [],
    rendererId: number | null = null,
) {
    const registration = commandHandlers.get(commandId);
    if (!registration) {
        throw new Error(`No runtime command is registered for "${commandId}".`);
    }

    // Command handlers may await capability requests, so run the whole handler
    // inside the renderer context instead of only passing it as a plain argument.
    return extensionInvocationContext.run({ rendererId }, () =>
        registration.handler(...args),
    );
}

export function getRuntimeDiagnostics(extension: ExtensionInfo) {
    const record = runtimeRecords.get(extension.id);
    if (!record) {
        return {
            activated: false,
            activatedAt: null,
            commands: [] as string[],
            views: [] as string[],
            terminalProfiles: [] as string[],
            debuggerProviders: [] as string[],
            workspaceIndexProviders: [] as string[],
            errors: [] as string[],
        };
    }

    return {
        activated: record.activated,
        activatedAt: record.activatedAt,
        commands: [...record.commands],
        views: [...record.views],
        terminalProfiles: [...record.terminalProfiles],
        debuggerProviders: [...record.debuggerProviders],
        workspaceIndexProviders: [...record.workspaceIndexProviders],
        errors: [...record.errors],
    };
}
