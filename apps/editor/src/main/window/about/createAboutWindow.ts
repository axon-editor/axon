/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// The About window is a single shared utility window that renders the same
// content as the in-app About modal without covering the editor. Reopening the
// native menu item focuses the existing window instead of stacking duplicates,
// matching how the Settings window behaves across multiple editor windows.

import { BrowserWindow, ipcMain, shell } from "electron";
import path from "path";
import { AXON_COMMANDS } from "../../../shared/commands/commands";
import { readBootAppearance } from "../../settings/boot/bootAppearance";
import {
    applyWindowGlass,
    getWindowGlassBackground,
    getWindowGlassConstructorOptions,
} from "../glass/windowGlass";

interface AboutWindowDependencies {
    axonDevServerUrl: string;
    isDev: boolean;
    isMac: boolean;
    isWindows: boolean;
    getAxonIconPath: () => string;
}

interface AboutWindow extends BrowserWindow {
    axonSurface?: string;
}

const ABOUT_WINDOW_SURFACE = "about";
const ABOUT_WINDOW_TITLE = "About Axon";
const ABOUT_WINDOW_WIDTH = 480;
const ABOUT_WINDOW_HEIGHT = 420;
const WINDOWS_CAPTION_HEIGHT = 36;
const WINDOWS_CAPTION_SYMBOL_COLOR = "#9aa4b8";

function isExternalHandlerUrl(href: string) {
    return /^(https?:|mailto:|tel:)/i.test(href);
}

function routeExternalNavigation(window: BrowserWindow) {
    window.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
        if (isExternalHandlerUrl(targetUrl)) {
            void shell.openExternal(targetUrl);
        }
        return { action: "deny" };
    });

    window.webContents.on("will-navigate", (event, targetUrl) => {
        if (!targetUrl || targetUrl === window.webContents.getURL()) return;
        event.preventDefault();
        if (isExternalHandlerUrl(targetUrl)) {
            void shell.openExternal(targetUrl);
        }
    });
}

export function createAboutWindow(deps: AboutWindowDependencies) {
    let aboutWindow: AboutWindow | null = null;

    function openAboutWindow() {
        if (aboutWindow && !aboutWindow.isDestroyed()) {
            if (aboutWindow.isMinimized()) aboutWindow.restore();
            aboutWindow.focus();
            return aboutWindow;
        }

        const bootAppearance = readBootAppearance();
        aboutWindow = new BrowserWindow({
            width: ABOUT_WINDOW_WIDTH,
            height: ABOUT_WINDOW_HEIGHT,
            resizable: false,
            maximizable: false,
            fullscreenable: false,
            title: ABOUT_WINDOW_TITLE,
            titleBarStyle: deps.isMac ? "hiddenInset" : "hidden",
            trafficLightPosition: deps.isMac ? { x: 12, y: 12 } : undefined,
            titleBarOverlay: deps.isWindows
                ? {
                      color: bootAppearance.background,
                      symbolColor: WINDOWS_CAPTION_SYMBOL_COLOR,
                      height: WINDOWS_CAPTION_HEIGHT,
                  }
                : undefined,
            ...getWindowGlassConstructorOptions(bootAppearance.glassMode),
            transparent: false,
            backgroundColor: getWindowGlassBackground(
                bootAppearance.glassMode,
                bootAppearance.background,
            ),
            icon: deps.getAxonIconPath(),
            webPreferences: {
                preload: path.join(
                    __dirname,
                    "../../../preload/about/index.js",
                ),
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                backgroundThrottling: false,
            },
        });
        aboutWindow.axonSurface = ABOUT_WINDOW_SURFACE;

        applyWindowGlass(
            aboutWindow,
            bootAppearance.glassMode,
            bootAppearance.background,
            bootAppearance.appearance,
        );
        routeExternalNavigation(aboutWindow);

        const bootAppearanceQuery = {
            axonBootAppearance: bootAppearance.appearance,
            axonBootBackground: bootAppearance.background,
            axonBootForeground: bootAppearance.foreground,
            axonBootAccent: bootAppearance.accent,
        };

        if (deps.isDev) {
            const rendererUrl = new URL(deps.axonDevServerUrl);
            rendererUrl.pathname = "/about.html";
            Object.entries(bootAppearanceQuery).forEach(([key, value]) => {
                rendererUrl.searchParams.set(key, value);
            });
            void aboutWindow.loadURL(rendererUrl.toString());
        } else {
            void aboutWindow.loadFile(
                path.join(__dirname, "../../../renderer/about.html"),
                { query: bootAppearanceQuery },
            );
        }

        aboutWindow.on("closed", () => {
            aboutWindow = null;
        });

        return aboutWindow;
    }

    ipcMain.handle("about:openWindow", () => {
        openAboutWindow();
    });

    ipcMain.handle("about:openUpdateNotes", (event) => {
        if (event.sender.id !== aboutWindow?.webContents.id) return false;

        // The About surface only summarizes update availability. The editor owns
        // the update modal and install controls, so route the click to an editor
        // window and focus it instead of duplicating that flow in a utility window.
        const targetWindow = BrowserWindow.getAllWindows().find((candidate) => {
            if (candidate.isDestroyed()) return false;
            if (candidate.webContents.isDestroyed()) return false;
            const surface = (candidate as AboutWindow).axonSurface;
            return (
                surface !== "settings" &&
                surface !== "extensions" &&
                surface !== "terminal" &&
                surface !== ABOUT_WINDOW_SURFACE
            );
        });
        if (!targetWindow) return false;

        if (targetWindow.isMinimized()) targetWindow.restore();
        targetWindow.focus();
        targetWindow.webContents.send(
            "menu:command",
            AXON_COMMANDS.OPEN_UPDATE_NOTES,
        );
        return true;
    });

    return { openAboutWindow };
}
