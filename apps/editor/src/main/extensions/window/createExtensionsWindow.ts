/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// One shared Extensions window keeps marketplace browsing independent from the
// editor surface. Reopening it focuses the existing window and updates its
// workspace scope or one-shot intent instead of stacking duplicate windows.

import { BrowserWindow, shell } from "electron";
import path from "path";
import { type ExtensionsWindowIntent } from "../../../shared/extensions/extensions";
import { readBootAppearance } from "../../settings/boot/bootAppearance";
import { type WorkspaceCapabilityRegistry } from "../../security/workspaceCapabilities";
import {
    applyWindowGlass,
    getWindowGlassBackground,
    getWindowGlassConstructorOptions,
} from "../../window/glass/windowGlass";

interface ExtensionsWindowDependencies {
    axonDevServerUrl: string;
    isDev: boolean;
    isMac: boolean;
    isWindows: boolean;
    getAxonIconPath: () => string;
    workspaceCapabilities: WorkspaceCapabilityRegistry;
}

const EXTENSIONS_WINDOW_SURFACE = "extensions";
const EXTENSIONS_WINDOW_TITLE = "Axon - Extensions";
const EXTENSIONS_WINDOW_WIDTH = 1220;
const EXTENSIONS_WINDOW_HEIGHT = 780;
const EXTENSIONS_WINDOW_MIN_WIDTH = 920;
const EXTENSIONS_WINDOW_MIN_HEIGHT = 560;
const WINDOWS_CAPTION_HEIGHT = 36;
const WINDOWS_CAPTION_SYMBOL_COLOR = "#9aa4b8";

type ExtensionsWindow = BrowserWindow & { axonSurface?: string };

function isExternalHandlerUrl(href: string) {
    return /^(https?:|mailto:|tel:)/i.test(href);
}

function routeExternalNavigation(window: BrowserWindow) {
    // Marketplace READMEs and source links should open in the user's browser
    // instead of navigating the utility window away from its extension UI.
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

function normalizeIntent(
    intent: ExtensionsWindowIntent | null | undefined,
): ExtensionsWindowIntent | null {
    if (!intent) return null;
    const normalized: ExtensionsWindowIntent = {};
    if (intent.tab === "installed" || intent.tab === "downloads") {
        normalized.tab = intent.tab;
    }
    if (typeof intent.query === "string" && intent.query.trim()) {
        normalized.query = intent.query.trim().slice(0, 200);
    }
    return normalized.tab || normalized.query ? normalized : null;
}

export function createExtensionsWindow(deps: ExtensionsWindowDependencies) {
    let extensionsWindow: ExtensionsWindow | null = null;
    let extensionsFolderPath: string | null = null;
    let pendingIntent: ExtensionsWindowIntent | null = null;

    function openExtensionsWindow(
        folderPath?: string | null,
        intent?: ExtensionsWindowIntent,
    ) {
        const nextFolderPath = folderPath ?? null;
        const normalizedIntent = normalizeIntent(intent);

        if (extensionsWindow && !extensionsWindow.isDestroyed()) {
            if (nextFolderPath !== extensionsFolderPath) {
                if (nextFolderPath) {
                    deps.workspaceCapabilities.authorize(
                        extensionsWindow.webContents.id,
                        nextFolderPath,
                    );
                }
                extensionsFolderPath = nextFolderPath;
                if (!extensionsWindow.webContents.isDestroyed()) {
                    extensionsWindow.webContents.send(
                        "extensions:workspace",
                        nextFolderPath,
                    );
                }
            }
            if (
                normalizedIntent &&
                !extensionsWindow.webContents.isDestroyed()
            ) {
                extensionsWindow.webContents.send(
                    "extensions:intent",
                    normalizedIntent,
                );
            }
            if (extensionsWindow.isMinimized()) extensionsWindow.restore();
            extensionsWindow.focus();
            return extensionsWindow;
        }

        const bootAppearance = readBootAppearance();
        extensionsWindow = new BrowserWindow({
            width: EXTENSIONS_WINDOW_WIDTH,
            height: EXTENSIONS_WINDOW_HEIGHT,
            minWidth: EXTENSIONS_WINDOW_MIN_WIDTH,
            minHeight: EXTENSIONS_WINDOW_MIN_HEIGHT,
            title: EXTENSIONS_WINDOW_TITLE,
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
                    "../../../preload/extensionsWindow.js",
                ),
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                backgroundThrottling: false,
            },
        });
        extensionsWindow.axonSurface = EXTENSIONS_WINDOW_SURFACE;
        extensionsFolderPath = nextFolderPath;
        pendingIntent = normalizedIntent;

        if (nextFolderPath) {
            deps.workspaceCapabilities.authorize(
                extensionsWindow.webContents.id,
                nextFolderPath,
            );
        }

        applyWindowGlass(
            extensionsWindow,
            bootAppearance.glassMode,
            bootAppearance.background,
            bootAppearance.appearance,
        );
        routeExternalNavigation(extensionsWindow);

        const bootAppearanceQuery = {
            axonBootAppearance: bootAppearance.appearance,
            axonBootBackground: bootAppearance.background,
            axonBootForeground: bootAppearance.foreground,
            axonBootAccent: bootAppearance.accent,
        };
        if (deps.isDev) {
            const rendererUrl = new URL(deps.axonDevServerUrl);
            rendererUrl.pathname = "/extensions.html";
            Object.entries(bootAppearanceQuery).forEach(([key, value]) => {
                rendererUrl.searchParams.set(key, value);
            });
            void extensionsWindow.loadURL(rendererUrl.toString());
        } else {
            void extensionsWindow.loadFile(
                path.join(__dirname, "../../../renderer/extensions.html"),
                { query: bootAppearanceQuery },
            );
        }

        extensionsWindow.on("closed", () => {
            extensionsWindow = null;
            extensionsFolderPath = null;
            pendingIntent = null;
        });
        return extensionsWindow;
    }

    function closeExtensionsWindow() {
        if (extensionsWindow && !extensionsWindow.isDestroyed()) {
            extensionsWindow.close();
        }
    }

    function getExtensionsWorkspace() {
        return extensionsFolderPath;
    }

    function consumeExtensionsIntent() {
        const intent = pendingIntent;
        pendingIntent = null;
        return intent;
    }

    return {
        openExtensionsWindow,
        closeExtensionsWindow,
        getExtensionsWorkspace,
        consumeExtensionsIntent,
    };
}
