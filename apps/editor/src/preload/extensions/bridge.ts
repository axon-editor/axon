/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import {
    type ExtensionActionResult,
    type ExtensionCommandExecutionResult,
    type ExtensionMarketplaceState,
    type ExtensionReadmeResult,
    type ExtensionReadmeAssetUrlsResult,
    type ExtensionState,
    type ExtensionsWindowIntent,
} from "../../shared/extensions/extensions";

const EXTENSION_IPC_CHANNELS = {
    list: "extensions:list",
    activate: "extensions:activate",
    setEnabled: "extensions:setEnabled",
    reload: "extensions:reload",
    marketplace: "extensions:marketplace",
    themeMarketplace: "extensions:themeMarketplace",
    install: "extensions:install",
    installTheme: "extensions:installTheme",
    uninstall: "extensions:uninstall",
    getReadme: "extensions:getReadme",
    getReadmeAssetUrls: "extensions:getReadmeAssetUrls",
    getAssetUrls: "extensions:getAssetUrls",
    openFolder: "extensions:openFolder",
    executeCommand: "extensions:executeCommand",
    openWindow: "extensions:openWindow",
    stateChanged: "extensions:stateChanged",
    openWebview: "extensions:openWebview",
} as const;

export const createExtensionsBridge = () => ({
    listExtensions: (folderPath?: string | null): Promise<ExtensionState> =>
        ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.list, folderPath),
    activateExtensionEvent: (
        activationEvent: string,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.activate,
            activationEvent,
            folderPath,
        ),
    executeExtensionCommand: (
        commandId: string,
        args?: unknown[],
        folderPath?: string | null,
    ): Promise<ExtensionCommandExecutionResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.executeCommand,
            commandId,
            args ?? [],
            folderPath,
        ),
    setExtensionEnabled: (
        extensionId: string,
        enabled: boolean,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.setEnabled,
            extensionId,
            enabled,
            folderPath,
        ),
    reloadExtensions: (
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.reload, folderPath),
    openExtensionsFolder: (
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.openFolder, folderPath),
    openExtensionsWindow: (
        folderPath?: string | null,
        intent?: ExtensionsWindowIntent,
    ): Promise<void> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.openWindow,
            folderPath,
            intent,
        ),
    onExtensionsStateChanged: (callback: (state: ExtensionState) => void) => {
        const handler = (_: unknown, state: ExtensionState) => callback(state);
        ipcRenderer.on(EXTENSION_IPC_CHANNELS.stateChanged, handler);
        return () =>
            ipcRenderer.removeListener(
                EXTENSION_IPC_CHANNELS.stateChanged,
                handler,
            );
    },
    onOpenExtensionWebviewRequest: (
        callback: (extensionId: string) => void,
    ) => {
        const handler = (_: unknown, extensionId: string) =>
            callback(extensionId);
        ipcRenderer.on(EXTENSION_IPC_CHANNELS.openWebview, handler);
        return () =>
            ipcRenderer.removeListener(
                EXTENSION_IPC_CHANNELS.openWebview,
                handler,
            );
    },
    listExtensionMarketplace: (): Promise<ExtensionMarketplaceState> =>
        ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.marketplace),
    installExtension: (
        extensionId: string,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.install,
            extensionId,
            folderPath,
        ),
    uninstallExtension: (
        extensionId: string,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.uninstall,
            extensionId,
            folderPath,
        ),
    getExtensionReadme: (extensionId: string): Promise<ExtensionReadmeResult> =>
        ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.getReadme, extensionId),
    getExtensionReadmeAssetUrls: (
        extensionId: string,
        relativePaths: string[],
    ): Promise<ExtensionReadmeAssetUrlsResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.getReadmeAssetUrls,
            extensionId,
            relativePaths,
        ),
    getExtensionAssetUrls: (
        extensionId: string,
        relativePaths: string[],
    ): Promise<ExtensionReadmeAssetUrlsResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.getAssetUrls,
            extensionId,
            relativePaths,
        ),
    listThemeMarketplace: (): Promise<ExtensionMarketplaceState> =>
        ipcRenderer.invoke(EXTENSION_IPC_CHANNELS.themeMarketplace),
    installThemeExtension: (
        extensionId: string,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(
            EXTENSION_IPC_CHANNELS.installTheme,
            extensionId,
            folderPath,
        ),
});
