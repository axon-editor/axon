/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Narrow preload for the dedicated About window. The surface only shows build
// facts, update availability, and theme colors, so it never receives the
// editor's filesystem, language, Git, or extension activation bridges.

import { contextBridge, ipcRenderer } from "electron";
import {
    type AppGlassMode,
    type AxonSettings,
} from "../../shared/core/settings";
import { type ExtensionState } from "../../shared/extensions/extensions";
import { type UpdateInfo } from "../../shared/core/updates";

contextBridge.exposeInMainWorld("axon", {
    surface: "about",
    platform: process.platform,
    getAppInfo: () => ipcRenderer.invoke("app:getInfo"),
    getSettings: (folderPath?: string | null): Promise<AxonSettings> =>
        ipcRenderer.invoke("settings:get", folderPath),
    listExtensions: (folderPath?: string | null): Promise<ExtensionState> =>
        ipcRenderer.invoke("extensions:list", folderPath),
    checkForUpdates: (): Promise<UpdateInfo> =>
        ipcRenderer.invoke("app:checkForUpdates"),
    copyText: (text: string): Promise<void> =>
        ipcRenderer.invoke("clipboard:writeText", text),
    openUpdatePage: (releaseUrl?: string): Promise<void> =>
        ipcRenderer.invoke("app:openUpdatePage", releaseUrl),
    openUpdateNotes: (): Promise<boolean> =>
        ipcRenderer.invoke("about:openUpdateNotes"),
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
});
