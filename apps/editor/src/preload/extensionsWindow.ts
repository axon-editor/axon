/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Narrow preload for the dedicated Extensions window. The surface only needs
// package discovery, marketplace actions, README assets, and theme sync, so it
// never receives the editor's core, filesystem, LSP, Git, or terminal bridges.

import { contextBridge, ipcRenderer } from "electron";
import { type AppGlassMode, type AxonSettings } from "../shared/core/settings";
import {
    type ExtensionActionResult,
    type ExtensionMarketplaceState,
    type ExtensionReadmeAssetUrlsResult,
    type ExtensionReadmeResult,
    type ExtensionState,
    type ExtensionsWindowIntent,
} from "../shared/extensions/extensions";

contextBridge.exposeInMainWorld("axon", {
    surface: "extensions",
    platform: process.platform,
    getSettings: (folderPath?: string | null): Promise<AxonSettings> =>
        ipcRenderer.invoke("settings:get", folderPath),
    listExtensions: (folderPath?: string | null): Promise<ExtensionState> =>
        ipcRenderer.invoke("extensions:list", folderPath),
    listExtensionMarketplace: (): Promise<ExtensionMarketplaceState> =>
        ipcRenderer.invoke("extensions:marketplace"),
    installExtension: (
        extensionId: string,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke("extensions:install", extensionId, folderPath),
    uninstallExtension: (
        extensionId: string,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke("extensions:uninstall", extensionId, folderPath),
    reloadExtensions: (
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke("extensions:reload", folderPath),
    openExtensionsFolder: (
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke("extensions:openFolder", folderPath),
    setExtensionEnabled: (
        extensionId: string,
        enabled: boolean,
        folderPath?: string | null,
    ): Promise<ExtensionActionResult> =>
        ipcRenderer.invoke(
            "extensions:setEnabled",
            extensionId,
            enabled,
            folderPath,
        ),
    getExtensionReadme: (extensionId: string): Promise<ExtensionReadmeResult> =>
        ipcRenderer.invoke("extensions:getReadme", extensionId),
    getExtensionReadmeAssetUrls: (
        extensionId: string,
        relativePaths: string[],
    ): Promise<ExtensionReadmeAssetUrlsResult> =>
        ipcRenderer.invoke(
            "extensions:getReadmeAssetUrls",
            extensionId,
            relativePaths,
        ),
    getExtensionAssetUrls: (
        extensionId: string,
        relativePaths: string[],
    ): Promise<ExtensionReadmeAssetUrlsResult> =>
        ipcRenderer.invoke(
            "extensions:getAssetUrls",
            extensionId,
            relativePaths,
        ),
    getExtensionsWorkspace: (): Promise<string | null> =>
        ipcRenderer.invoke("extensions:getWorkspace"),
    onExtensionsWorkspaceChanged: (
        callback: (folderPath: string | null) => void,
    ) => {
        const handler = (_: unknown, folderPath: string | null) =>
            callback(folderPath);
        ipcRenderer.on("extensions:workspace", handler);
        return () =>
            ipcRenderer.removeListener("extensions:workspace", handler);
    },
    consumeExtensionsIntent: (): Promise<ExtensionsWindowIntent | null> =>
        ipcRenderer.invoke("extensions:consumeIntent"),
    onExtensionsIntent: (
        callback: (intent: ExtensionsWindowIntent) => void,
    ) => {
        const handler = (_: unknown, intent: ExtensionsWindowIntent) =>
            callback(intent);
        ipcRenderer.on("extensions:intent", handler);
        return () => ipcRenderer.removeListener("extensions:intent", handler);
    },
    onExtensionsStateChanged: (callback: (state: ExtensionState) => void) => {
        const handler = (_: unknown, state: ExtensionState) => callback(state);
        ipcRenderer.on("extensions:stateChanged", handler);
        return () =>
            ipcRenderer.removeListener("extensions:stateChanged", handler);
    },
    closeExtensionsWindow: (): Promise<void> =>
        ipcRenderer.invoke("extensions:closeWindow"),
    openExtensionWebview: (extensionId: string): Promise<boolean> =>
        ipcRenderer.invoke("extensions:requestWebview", extensionId),
    openExternalLink: (href: string): Promise<void> =>
        ipcRenderer.invoke("shell:openExternal", href),
    setWindowGlass: (
        mode: AppGlassMode,
        opaqueBackground: string,
        appearance: "light" | "dark",
    ): Promise<void> =>
        ipcRenderer.invoke(
            "window:setGlass",
            mode,
            opaqueBackground,
            appearance,
        ),
    refreshWindowGlass: (): Promise<void> =>
        ipcRenderer.invoke("window:refreshGlass"),
    onSettingsPreview: (callback: (settings: AxonSettings) => void) => {
        const handler = (_: unknown, settings: AxonSettings) =>
            callback(settings);
        ipcRenderer.on("settings:preview", handler);
        return () => ipcRenderer.removeListener("settings:preview", handler);
    },
    onSettingsChanged: (callback: (settings: AxonSettings) => void) => {
        const handler = (_: unknown, settings: AxonSettings) =>
            callback(settings);
        ipcRenderer.on("settings:changed", handler);
        return () => ipcRenderer.removeListener("settings:changed", handler);
    },
});
