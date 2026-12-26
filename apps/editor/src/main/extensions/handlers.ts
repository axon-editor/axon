/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs";
import { ipcMain, shell, webContents } from "electron";
import {
    AGENT_API_IPC_CHANNELS,
    EXTENSION_IPC_CHANNELS,
    TABS_IPC_CHANNELS,
    TERMINAL_API_IPC_CHANNELS,
} from "@axon/ipc";
import {
    type ExtensionActionResult,
    type ExtensionCommandExecutionResult,
    type ExtensionMarketplaceState,
    type ExtensionReadmeResult,
    type ExtensionReadmeAssetUrlsResult,
    type ExtensionState,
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
import { getUserExtensionsPath } from "./paths";
import { type WorkspaceCapabilityRegistry } from "../security/workspaceCapabilities";

export function registerExtensionHandlers(
    workspaceCapabilities: WorkspaceCapabilityRegistry,
) {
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

    const authorizeFolder = (rendererId: number, folderPath?: string | null) =>
        folderPath
            ? workspaceCapabilities.assertRoot(rendererId, folderPath)
            : folderPath;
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

            return await extensionHostService.setEnabled(
                extensionId,
                enabled,
                authorizeFolder(event.sender.id, folderPath),
            );
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.reload,
        async (
            event,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            return await extensionHostService.reload(
                authorizeFolder(event.sender.id, folderPath),
            );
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
            return await extensionHostService.install(
                extensionId,
                authorizeFolder(event.sender.id, folderPath),
            );
        },
    );

    ipcMain.handle(
        EXTENSION_IPC_CHANNELS.uninstall,
        async (
            event,
            extensionId: string,
            folderPath?: string | null,
        ): Promise<ExtensionActionResult> => {
            return await extensionHostService.uninstall(
                extensionId,
                authorizeFolder(event.sender.id, folderPath),
            );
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
            return await extensionHostService.install(
                extensionId,
                authorizeFolder(event.sender.id, folderPath),
            );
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
}
