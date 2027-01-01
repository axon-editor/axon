/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs";
import { app, BrowserWindow, ipcMain, shell, webContents } from "electron";
import {
    AGENT_API_IPC_CHANNELS,
    DEBUG_API_IPC_CHANNELS,
    EXTENSION_IPC_CHANNELS,
    GIT_API_IPC_CHANNELS,
    LANGUAGES_API_IPC_CHANNELS,
    OUTPUT_API_IPC_CHANNELS,
    SETTINGS_API_IPC_CHANNELS,
    TABS_IPC_CHANNELS,
    TASKS_API_IPC_CHANNELS,
    TERMINAL_API_IPC_CHANNELS,
    TESTING_API_IPC_CHANNELS,
    TOAST_API_IPC_CHANNELS,
    WEBVIEW_API_IPC_CHANNELS,
    WORKSPACE_API_IPC_CHANNELS,
} from "@axon/ipc";
import {
    type ExtensionActionResult,
    type ExtensionCommandExecutionResult,
    type ExtensionMarketplaceState,
    type ExtensionReadmeResult,
    type ExtensionReadmeAssetUrlsResult,
    type ExtensionState,
    type ExtensionsWindowIntent,
} from "../../shared/extensions/extensions";
import { extensionHostService } from "./host/service";
import {
    configureExtensionPreviewHost,
    createExtensionPreviewHost,
} from "./host/preview/previewHost";
import { configureTabsHost, createTabsHost } from "../tabs/host/tabsHost";
import {
    configureTerminalHost,
    createTerminalHost,
} from "../terminal/api/host/terminalHost";
import {
    configureAgentHost,
    createAgentHost,
} from "../agent/api/host/agentHost";
import {
    configureWorkspaceHost,
    createWorkspaceHost,
} from "../workspace/api/host/workspaceHost";
import {
    configureGitHost,
    createGitHost,
} from "../git/api/host/gitHost";
import {
    configureSettingsHost,
    createSettingsHost,
} from "../settings/api/host/settingsHost";
import {
    configureTasksHost,
    createTasksHost,
} from "../tasks/api/host/tasksHost";
import {
    configureTestingHost,
    createTestingHost,
} from "../tests/api/host/testingHost";
import {
    configureDebugHost,
    createDebugHost,
} from "../debugger/api/host/debugHost";
import {
    configureLanguagesHost,
    createLanguagesHost,
} from "../lsp/api/host/languagesHost";
import {
    configureWebviewHost,
    createWebviewHost,
} from "./api/webview/host/webviewHost";
import {
    configureStorageHost,
    createStorageHost,
} from "./api/storage/host/storageHost";
import {
    configureOutputHost,
    createOutputHost,
} from "./api/output/host/outputHost";
import {
    configureToastHost,
    createToastHost,
} from "./api/toast/host/toastHost";
import { getUserExtensionsPath } from "./paths";
import { type WorkspaceCapabilityRegistry } from "../security/workspaceCapabilities";

interface ExtensionWindowController {
    openExtensionsWindow: (
        folderPath?: string | null,
        intent?: ExtensionsWindowIntent,
    ) => unknown;
    closeExtensionsWindow: () => void;
    getExtensionsWorkspace: () => string | null;
    consumeExtensionsIntent: () => ExtensionsWindowIntent | null;
}

export function registerExtensionHandlers(
    workspaceCapabilities: WorkspaceCapabilityRegistry,
    extensionsWindow?: ExtensionWindowController,
) {
    configureStorageHost(
        createStorageHost({
            getUserDataPath: () => app.getPath("userData"),
        }),
    );
    const previewHost = createExtensionPreviewHost({
        sendToRenderer: (rendererId, event) => {
            // webContents.fromId is safer than BrowserWindow.getFocusedWindow here
            // because the preview belongs to the window that invoked the extension,
            // even if another window has focus by the time the preview is requested.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(EXTENSION_IPC_CHANNELS.previewOpen, event);
            return true;
        },
    });
    configureExtensionPreviewHost(previewHost);
    ipcMain.on(EXTENSION_IPC_CHANNELS.previewOpenResult, (event, payload) => {
        // The sender id lets the host reject an acknowledgement from a different
        // window instead of resolving another window's pending preview request.
        previewHost.handleResult(event.sender.id, payload);
    });

    const tabsHost = createTabsHost({
        sendToRenderer: (rendererId, request) => {
            // Tabs are mutated only by the renderer that owns the layout, so route
            // each request to the invoking window instead of broadcasting.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(TABS_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureTabsHost(tabsHost);
    ipcMain.on(TABS_IPC_CHANNELS.result, (event, payload) => {
        // The same sender check protects against stale tab acknowledgements after
        // a window reload or a concurrent request from another window.
        tabsHost.handleResult(event.sender.id, payload);
    });

    const terminalHost = createTerminalHost({
        sendToRenderer: (rendererId, request) => {
            // Terminal sessions live in the renderer that owns the terminal tab, so
            // each request is addressed to that window instead of broadcast.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(TERMINAL_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureTerminalHost(terminalHost);
    ipcMain.on(TERMINAL_API_IPC_CHANNELS.result, (event, payload) => {
        // The sender id keeps a stale renderer from resolving another window's
        // pending terminal operation.
        terminalHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(TERMINAL_API_IPC_CHANNELS.event, (event, payload) => {
        // Data and exit events are accepted only from the renderer that owns the
        // session according to the host's ownership map.
        terminalHost.handleEvent(event.sender.id, payload);
    });

    const agentHost = createAgentHost({
        sendToRenderer: (rendererId, request) => {
            // Agent surface state lives in the renderer that owns the sidebar, so
            // open, send, cancel, and conversation queries route to that window.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(AGENT_API_IPC_CHANNELS.request, request);
            return true;
        },
        listAgents: async () => {
            const state = await extensionHostService.getState();
            return state.extensions.flatMap((extension) =>
                extension.contributes.agents.map((agent) => ({
                    id: agent.id,
                    title: agent.title,
                    description: agent.description,
                    view: agent.view,
                })),
            );
        },
    });
    configureAgentHost(agentHost);
    ipcMain.on(AGENT_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching prevents a stale agent response from resolving another
        // window's pending request.
        agentHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(AGENT_API_IPC_CHANNELS.event, (event, payload) => {
        // Agent events are forwarded only when the host ownership map matches the
        // renderer and extension that started the run.
        agentHost.handleEvent(event.sender.id, payload);
    });

    const workspaceHost = createWorkspaceHost({
        sendToRenderer: (rendererId, request) => {
            // Workspace state lives in the window that owns the open roots and
            // watcher, so requests route back there instead of broadcasting.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(WORKSPACE_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureWorkspaceHost(workspaceHost);
    ipcMain.on(WORKSPACE_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale workspace response from resolving another
        // window's pending request after a reload.
        workspaceHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(WORKSPACE_API_IPC_CHANNELS.event, (event, payload) => {
        // File watcher events are delivered only to extension listeners that
        // registered for this renderer window.
        workspaceHost.handleEvent(event.sender.id, payload);
    });

    const gitHost = createGitHost({
        sendToRenderer: (rendererId, request) => {
            // Git UI state and the preload Git bridges live in the window that
            // invoked the extension, so each request targets that window only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(GIT_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureGitHost(gitHost);
    ipcMain.on(GIT_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps stale Git responses from resolving a request
        // that belongs to another window.
        gitHost.handleResult(event.sender.id, payload);
    });

    const settingsHost = createSettingsHost({
        sendToRenderer: (rendererId, request) => {
            // Settings UI state and the preload settings bridge live in the
            // invoking editor window, so each request targets that window only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(SETTINGS_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureSettingsHost(settingsHost);
    ipcMain.on(SETTINGS_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale settings result from resolving another
        // window's pending request after a reload.
        settingsHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(SETTINGS_API_IPC_CHANNELS.event, (event, payload) => {
        // Settings change events are delivered only to extension listeners
        // registered for this renderer window.
        settingsHost.handleEvent(event.sender.id, payload);
    });

    const tasksHost = createTasksHost({
        sendToRenderer: (rendererId, request) => {
            // Task output and the task runner UI live in the window that invoked
            // the extension, so each request targets that window only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(TASKS_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureTasksHost(tasksHost);
    ipcMain.on(TASKS_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale task response from resolving a pending
        // request that belongs to another window.
        tasksHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(TASKS_API_IPC_CHANNELS.event, (event, payload) => {
        // Output and finish events are forwarded only to listeners registered for
        // this renderer window.
        tasksHost.handleEvent(event.sender.id, payload);
    });

    const testingHost = createTestingHost({
        sendToRenderer: (rendererId, request) => {
            // Test discovery, test output, and the Test Explorer modal live in
            // the window that invoked the extension, so requests target it only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(TESTING_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureTestingHost(testingHost);
    ipcMain.on(TESTING_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale testing result from resolving another
        // window's pending request after a reload.
        testingHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(TESTING_API_IPC_CHANNELS.event, (event, payload) => {
        // Test output and finish events go only to listeners registered for this
        // renderer window.
        testingHost.handleEvent(event.sender.id, payload);
    });

    const debugHost = createDebugHost({
        sendToRenderer: (rendererId, request) => {
            // Debugger sessions, adapter status, and the Debugger modal live in
            // the window that invoked the extension, so requests target it only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(DEBUG_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureDebugHost(debugHost);
    ipcMain.on(DEBUG_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale debug result from resolving another
        // window's pending request after a reload.
        debugHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(DEBUG_API_IPC_CHANNELS.event, (event, payload) => {
        // Session snapshot and close events go only to listeners registered for
        // this renderer window.
        debugHost.handleEvent(event.sender.id, payload);
    });

    const languagesHost = createLanguagesHost({
        sendToRenderer: (rendererId, request) => {
            // Language server status, the Language Tools modal, and LSP events
            // live in the window that invoked the extension, so requests target
            // it only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(LANGUAGES_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureLanguagesHost(languagesHost);
    ipcMain.on(LANGUAGES_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale languages result from resolving another
        // window's pending request after a reload.
        languagesHost.handleResult(event.sender.id, payload);
    });
    ipcMain.on(LANGUAGES_API_IPC_CHANNELS.event, (event, payload) => {
        // Diagnostics and log events go only to listeners registered for this
        // renderer window.
        languagesHost.handleEvent(event.sender.id, payload);
    });

    const webviewHost = createWebviewHost({
        sendToRenderer: (rendererId, request) => {
            // Webview tabs belong to the layout of the window that invoked the
            // extension, so each open targets that renderer only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(WEBVIEW_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureWebviewHost(webviewHost);
    ipcMain.on(WEBVIEW_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale webview result from resolving another
        // window's pending request after a reload.
        webviewHost.handleResult(event.sender.id, payload);
    });

    const outputHost = createOutputHost({
        sendToRenderer: (rendererId, request) => {
            // Output entries and panel state live in the invoking window, so
            // every append, read, and open targets that renderer only.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(OUTPUT_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureOutputHost(outputHost);
    ipcMain.on(OUTPUT_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale output result from resolving another
        // window's pending request after a reload.
        outputHost.handleResult(event.sender.id, payload);
    });

    const toastHost = createToastHost({
        sendToRenderer: (rendererId, request) => {
            // Toast messages render in the invoking window only, matching the
            // renderer-local toast store that acknowledges each request.
            const target = webContents.fromId(rendererId);
            if (!target || target.isDestroyed()) return false;
            target.send(TOAST_API_IPC_CHANNELS.request, request);
            return true;
        },
    });
    configureToastHost(toastHost);
    ipcMain.on(TOAST_API_IPC_CHANNELS.result, (event, payload) => {
        // Sender matching keeps a stale toast result from resolving another
        // window's pending request after a reload.
        toastHost.handleResult(event.sender.id, payload);
    });

    const authorizeFolder = (rendererId: number, folderPath?: string | null) =>
        folderPath
            ? workspaceCapabilities.assertRoot(rendererId, folderPath)
            : folderPath;

    // Installing or toggling a theme/icon pack in the Extensions window must
    // update editor and Settings windows without a manual reload. Broadcasting
    // the same ExtensionState result every window already knows keeps their
    // pickers and contribution lists converged.
    const broadcastExtensionState = (
        state: ExtensionState,
        exceptRendererId?: number,
    ) => {
        for (const window of BrowserWindow.getAllWindows()) {
            if (window.isDestroyed() || window.webContents.isDestroyed()) {
                continue;
            }
            if (
                exceptRendererId !== undefined &&
                window.webContents.id === exceptRendererId
            ) {
                continue;
            }
            try {
                window.webContents.send(
                    EXTENSION_IPC_CHANNELS.stateChanged,
                    state,
                );
            } catch {
                // A window can disappear during quit while a broadcast is in
                // flight. Dropping that late state event is safer than crashing.
            }
        }
    };
    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.list,
        async (event, folderPath?: string | null): Promise<ExtensionState> => {
            return await extensionHostService.getState(
                authorizeFolder(event.sender.id, folderPath),
            );
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.activate,
        async (
            event,
            activationEvent: string,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            return await extensionHostService.activate(
                activationEvent,
                authorizeFolder(event.sender.id, folderPath),
                event.sender.id,
            );
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.executeCommand,
        async (
            event,
            commandId: string,
            args: unknown[] = [],
            folderPath?: string | null,
        ): Promise<ExtensionCommandExecutionResult> => {
            return await extensionHostService.executeCommand(
                commandId,
                args,
                authorizeFolder(event.sender.id, folderPath),
                event.sender.id,
            );
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.setEnabled,
        async (
            event,
            extensionId: string,
            enabled: boolean,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            if (!extensionId || extensionId === "axon.builtin") {
                return {
                    ok: false,
                    message: "Built-in extensions cannot be disabled.",
                    state: await extensionHostService.getState(
                        authorizeFolder(event.sender.id, folderPath),
                    ),
                };
            }

            const result = await extensionHostService.setEnabled(
                extensionId,
                enabled,
                authorizeFolder(event.sender.id, folderPath),
            );
            if (result.ok) {
                broadcastExtensionState(result.state, event.sender.id);
            }
            return result;
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.reload,
        async (
            event,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            const result = await extensionHostService.reload(
                authorizeFolder(event.sender.id, folderPath),
            );
            if (result.ok) {
                broadcastExtensionState(result.state, event.sender.id);
            }
            return result;
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.marketplace,
        async (): Promise<ExtensionMarketplaceState> => {
            return await extensionHostService.getMarketplaceState();
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.themeMarketplace,
        async (): Promise<ExtensionMarketplaceState> => {
            return await extensionHostService.getMarketplaceState();
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.install,
        async (
            event,
            extensionId: string,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            const result = await extensionHostService.install(
                extensionId,
                authorizeFolder(event.sender.id, folderPath),
            );
            if (result.ok) {
                broadcastExtensionState(result.state, event.sender.id);
            }
            return result;
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.uninstall,
        async (
            event,
            extensionId: string,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            const result = await extensionHostService.uninstall(
                extensionId,
                authorizeFolder(event.sender.id, folderPath),
            );
            if (result.ok) {
                broadcastExtensionState(result.state, event.sender.id);
            }
            return result;
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.getReadme,
        async (_event, extensionId: string): Promise<ExtensionReadmeResult> => {
            return extensionHostService.getReadme(extensionId);
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.getReadmeAssetUrls,
        async (
            event,
            extensionId: string,
            relativePaths: string[],
        ): Promise<ExtensionReadmeAssetUrlsResult> => {
            return extensionHostService.getReadmeAssetUrls(
                event.sender.id,
                extensionId,
                relativePaths,
            );
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.getAssetUrls,
        async (
            event,
            extensionId: string,
            relativePaths: string[],
        ): Promise<ExtensionReadmeAssetUrlsResult> => {
            return extensionHostService.getAssetUrls(
                event.sender.id,
                extensionId,
                relativePaths,
            );
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.installTheme,
        async (
            event,
            extensionId: string,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            const result = await extensionHostService.install(
                extensionId,
                authorizeFolder(event.sender.id, folderPath),
            );
            if (result.ok) {
                broadcastExtensionState(result.state, event.sender.id);
            }
            return result;
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.openFolder,
        async (
            event,
            workspacePath?: string | null,
        ): Promise<ExtensionActionResult> => {
            const authorizedWorkspacePath = authorizeFolder(
                event.sender.id,
                workspacePath,
            );
            const userExtensionsPath = getUserExtensionsPath();
            fs.mkdirSync(userExtensionsPath, { recursive: true });
            const openError = await shell.openPath(userExtensionsPath);

            // Electron reports shell.openPath failures as a returned string instead
            // of throwing. Returning a normal action result keeps the renderer from
            // showing a vague IPC failure when Finder cannot open the folder for
            // platform or permission reasons.
            if (openError) {
                return {
                    ok: false,
                    message: openError,
                    state: await extensionHostService.getState(
                        authorizedWorkspacePath,
                    ),
                };
            }

            return {
                ok: true,
                message: "Opened user extensions folder.",
                state: await extensionHostService.getState(
                    authorizedWorkspacePath,
                ),
            };
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.openWindow,
        (
            event,
            folderPath?: string | null,
            intent?: ExtensionsWindowIntent,
        ) => {
            const authorizedFolderPath = authorizeFolder(
                event.sender.id,
                folderPath,
            );
            extensionsWindow?.openExtensionsWindow(
                authorizedFolderPath ?? null,
                intent,
            );
        },
    );

    ipcMain.handle(EXTENSION_IPC_CHANNELS.closeWindow, () => {
        extensionsWindow?.closeExtensionsWindow();
    });

    ipcMain.handle(EXTENSION_IPC_CHANNELS.getWorkspace, () => {
        return extensionsWindow?.getExtensionsWorkspace() ?? null;
    });

    ipcMain.handle(EXTENSION_IPC_CHANNELS.consumeIntent, () => {
        return extensionsWindow?.consumeExtensionsIntent() ?? null;
    });

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.requestWebview,
        (_event, extensionId: string) => {
            const targetWindow = BrowserWindow.getAllWindows().find(
                (window) => {
                    if (window.isDestroyed()) return false;
                    if (window.webContents.isDestroyed()) return false;
                    const surface = (
                        window as BrowserWindow & {
                            axonSurface?: string;
                        }
                    ).axonSurface;
                    return (
                        surface !== "settings" &&
                        surface !== "terminal" &&
                        surface !== "about" &&
                        surface !== "extensions"
                    );
                },
            );
            if (!targetWindow) return false;
            targetWindow.webContents.send(
                EXTENSION_IPC_CHANNELS.openWebview,
                extensionId,
            );
            if (targetWindow.isMinimized()) targetWindow.restore();
            targetWindow.focus();
            return true;
        },
    );
}
