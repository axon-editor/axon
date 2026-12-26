/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Narrow preload for the dedicated Settings window (editor.openSettingsIn =
// "window"). It deliberately exposes only the bridges the settings surface
// needs: settings persistence, live preview + action relays, theme/font/model
// pickers, and a read-only extension listing for the theme registry. There is
// no coreRequest, filesystem, LSP, or Git surface here, so the settings renderer
// has the smallest privileged attack surface of any Axon window.

import { contextBridge, ipcRenderer } from "electron";
import {
    type AppGlassMode,
    type AxonSettings,
    type CustomFont,
} from "../shared/core/settings";
import {
    type ExtensionReadmeAssetUrlsResult,
    type ExtensionState,
    type ExtensionsWindowIntent,
} from "../shared/extensions/extensions";
import { type AiModelInfo } from "../shared/ai/ai";
import { type PythonWorkspaceEnvironmentStatus } from "../shared/editor/language/lsp/lsp";

contextBridge.exposeInMainWorld("axon", {
    surface: "settings",
    platform: process.platform,
    getSettings: (folderPath?: string | null): Promise<AxonSettings> =>
        ipcRenderer.invoke("settings:get", folderPath),
    updateSettings: (
        settings: AxonSettings,
        folderPath?: string | null,
    ): Promise<AxonSettings> =>
        ipcRenderer.invoke("settings:update", settings, folderPath),
    // Live draft preview: main relays it to the editor windows but never writes
    // it, keeping the window surface consistent with the tab surface's preview.
    previewSettings: (settings: AxonSettings): Promise<void> =>
        ipcRenderer.invoke("settings:preview", settings),
    sendSettingsAction: (
        action: "openLanguageTools" | "openExtensions" | "viewLogs",
    ): Promise<void> => ipcRenderer.invoke("settings:action", action),
    closeSettingsWindow: (): Promise<void> =>
        ipcRenderer.invoke("settings:closeWindow"),
    // The window is shared across editor windows, so its workspace scope comes
    // from main rather than from whichever editor last opened it.
    getSettingsWorkspace: (): Promise<string | null> =>
        ipcRenderer.invoke("settings:getWorkspace"),
    onSettingsWorkspaceChanged: (
        callback: (folderPath: string | null) => void,
    ) => {
        const handler = (_: unknown, folderPath: string | null) =>
            callback(folderPath);
        ipcRenderer.on("settings:workspace", handler);
        return () => ipcRenderer.removeListener("settings:workspace", handler);
    },
    importFont: (): Promise<CustomFont | null> =>
        ipcRenderer.invoke("dialog:importFont"),
    listAvailableFonts: (): Promise<CustomFont[]> =>
        ipcRenderer.invoke("fonts:listAvailable"),
    selectEditorBackgroundImage: (): Promise<string | null> =>
        ipcRenderer.invoke("dialog:selectEditorBackgroundImage"),
    selectPythonVirtualEnv: (
        folderPath?: string | null,
    ): Promise<{
        virtualEnvPath: string;
        interpreterPath: string;
    } | null> =>
        ipcRenderer.invoke("dialog:selectPythonVirtualEnv", folderPath),
    getPythonWorkspaceEnvironment: (
        folderPath?: string | null,
        activeLanguageId?: string,
    ): Promise<PythonWorkspaceEnvironmentStatus> =>
        ipcRenderer.invoke(
            "settings:getPythonEnvironment",
            folderPath,
            activeLanguageId,
        ),
    listAiModels: (folderPath?: string | null): Promise<AiModelInfo[]> =>
        ipcRenderer.invoke("ai:listModels", folderPath),
    getFinderSyncEnabled: (): Promise<boolean> =>
        ipcRenderer.invoke("finderSync:getEnabled"),
    setFinderSyncEnabled: (enabled: boolean): Promise<boolean> =>
        ipcRenderer.invoke("finderSync:setEnabled", enabled),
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
    // Listing extension metadata (never activating them) is enough to feed
    // getEnabledExtensionThemes so the theme picker and window chrome resolve the
    // same built-in registry as the editor without running every extension's
    // onStartup work just to open the settings pane.
    listExtensions: (folderPath?: string | null): Promise<ExtensionState> =>
        ipcRenderer.invoke("extensions:list", folderPath),
    getExtensionAssetUrls: (
        extensionId: string,
        relativePaths: string[],
    ): Promise<ExtensionReadmeAssetUrlsResult> =>
        ipcRenderer.invoke(
            "extensions:getAssetUrls",
            extensionId,
            relativePaths,
        ),
    openExtensionsWindow: (
        folderPath?: string | null,
        intent?: ExtensionsWindowIntent,
    ): Promise<void> =>
        ipcRenderer.invoke("extensions:openWindow", folderPath, intent),
    onExtensionsStateChanged: (callback: (state: ExtensionState) => void) => {
        const handler = (_: unknown, state: ExtensionState) => callback(state);
        ipcRenderer.on("extensions:stateChanged", handler);
        return () =>
            ipcRenderer.removeListener("extensions:stateChanged", handler);
    },
});
