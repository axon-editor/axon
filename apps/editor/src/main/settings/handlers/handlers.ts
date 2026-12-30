/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { BrowserWindow, dialog, ipcMain, Menu } from "electron";
import fs from "fs";
import path from "path";
import { type PythonWorkspaceEnvironmentStatus } from "../../../shared/editor/language/lsp/lsp";
import {
    normalizeSettings,
    type AxonSettings,
    type CustomFont,
} from "../../../shared/core/settings";
import {
    readSettingsForFolder,
    writeSettingsToDisk,
    writeWorkspaceOverlayToDisk,
} from "../store/io";
import {
    importCustomFontFile,
    listAvailableLocalFonts,
} from "../../fonts/fonts";
import { getSettingsPath, getUserSettingsPath } from "../store/paths";
import { pickWorkspaceOverlay, lspSettingsEqual } from "../workspace/scope";
import { setClientId } from "../../spotify/api/spotifyApi";
import { AXON_SPOTIFY_CLIENT_ID } from "../../generated/buildConfig";
import { AXON_AUTO_SAVE_MENU_ITEM_ID } from "../../window/menu/menu";
import { extensionHostService } from "../../extensions/host/service";
import { writeBootAppearance } from "../boot/bootAppearance";
import {
    applyWindowGlass,
    refreshWindowGlass,
} from "../../window/glass/windowGlass";
import {
    detectPythonVirtualEnvForWorkspace,
    getPythonInterpreterFromVirtualEnv,
    isPythonWorkspace,
    resolvePythonEnvironmentSelection,
} from "../../lsp/discovery/pythonEnvironment";

const EMPTY_PYTHON_WORKSPACE_STATUS: PythonWorkspaceEnvironmentStatus = {
    pythonDetected: false,
    virtualEnvPath: "",
    interpreterPath: "",
};

function getConfiguredPythonEnvironment(settings: AxonSettings) {
    const directInterpreter = settings.lsp.pythonInterpreterPath;
    if (directInterpreter && fs.existsSync(directInterpreter)) {
        return {
            virtualEnvPath: settings.lsp.pythonVirtualEnvPath,
            interpreterPath: directInterpreter,
        };
    }

    const environmentInterpreter = getPythonInterpreterFromVirtualEnv(
        settings.lsp.pythonVirtualEnvPath,
    );
    return environmentInterpreter
        ? {
              virtualEnvPath: settings.lsp.pythonVirtualEnvPath,
              interpreterPath: environmentInterpreter,
          }
        : null;
}

async function resolvePythonWorkspaceStatus(
    folderPath: string,
    settings: AxonSettings,
    useConfiguredEnvironment: boolean,
    activeLanguageId = "",
): Promise<PythonWorkspaceEnvironmentStatus> {
    const activeFileIsPython =
        activeLanguageId.trim().toLowerCase() === "python";
    if (!activeFileIsPython && !isPythonWorkspace(folderPath)) {
        return EMPTY_PYTHON_WORKSPACE_STATUS;
    }

    const configuredEnvironment = useConfiguredEnvironment
        ? getConfiguredPythonEnvironment(settings)
        : null;
    const selectedEnvironment =
        configuredEnvironment ??
        (await detectPythonVirtualEnvForWorkspace(folderPath));
    const environment = await resolvePythonEnvironmentSelection(
        selectedEnvironment,
        folderPath,
    );
    return {
        pythonDetected: true,
        virtualEnvPath: environment.virtualEnvPath,
        interpreterPath: environment.interpreterPath,
    };
}

interface SettingsHandlersDependencies {
    authorizeWorkspaceRoot: (
        rendererId: number,
        rootPath: string,
        persist?: boolean,
    ) => string;
    assertWorkspaceRoot: (rendererId: number, rootPath: string) => string;
    authorizeReadOnlyFile: (rendererId: number, filePath: string) => string;
    authorizeFile: (rendererId: number, filePath: string) => string;
    getActiveLanguageServers: () => Iterable<{
        id: string;
        folderPath: string;
    }>;
    notifyPythonConfigurationForFolder: (folderPath: string) => void;
    startPythonLanguageServerForFolder: (folderPath: string) => Promise<void>;
    openSettingsWindow: (folderPath?: string | null) => void;
    closeSettingsWindow: () => void;
    getSettingsWorkspace: () => string | null;
    broadcastSettingsToEditorWindows: (
        channel: string,
        payload?: unknown,
        exceptRendererId?: number,
    ) => void;
}

export function registerSettingsHandlers(deps: SettingsHandlersDependencies) {
    ipcMain.handle(
        "window:setGlass",
        (
            event,
            mode: unknown,
            opaqueBackground: string,
            appearance: unknown,
        ) => {
            applyWindowGlass(
                BrowserWindow.fromWebContents(event.sender),
                mode,
                opaqueBackground,
                appearance,
            );
        },
    );

    // The renderer asks for this after the first Glass frame paints. The initial
    // setGlass invalidation can arrive before the new Glass CSS is committed, so
    // the transition needs one more full repaint once the renderer has content
    // that matches the native material.
    ipcMain.handle("window:refreshGlass", (event) => {
        refreshWindowGlass(BrowserWindow.fromWebContents(event.sender));
    });

    ipcMain.handle("menu:setAutoSaveChecked", (_event, checked: boolean) => {
        const menuItem = Menu.getApplicationMenu()?.getMenuItemById(
            AXON_AUTO_SAVE_MENU_ITEM_ID,
        );
        if (menuItem) menuItem.checked = Boolean(checked);
    });

    ipcMain.handle("dialog:openFolder", async (event) => {
        const result = await dialog.showOpenDialog({
            properties: ["openDirectory"],
        });

        if (result.canceled || result.filePaths.length === 0) {
            return null;
        }

        return deps.authorizeWorkspaceRoot(
            event.sender.id,
            result.filePaths[0],
            true,
        );
    });

    ipcMain.handle(
        "dialog:saveFileAs",
        async (event, suggestedPath: string, content: string) => {
            const result = await dialog.showSaveDialog({
                title: "Save As",
                defaultPath: suggestedPath,
            });
            if (result.canceled || !result.filePath) return null;

            // The native save dialog is the authority for an out-of-workspace target.
            // Writing in main keeps that explicit user choice separate from the broad
            // Core filesystem API and prevents the renderer from silently inventing a
            // destination that was never approved by the operating-system dialog.
            await fs.promises.mkdir(path.dirname(result.filePath), {
                recursive: true,
            });
            await fs.promises.writeFile(result.filePath, content, "utf8");
            deps.authorizeWorkspaceRoot(
                event.sender.id,
                path.dirname(result.filePath),
                true,
            );
            return result.filePath;
        },
    );

    ipcMain.handle("dialog:importFont", async (event) => {
        const result = await dialog.showOpenDialog({
            properties: ["openFile"],
            filters: [
                {
                    name: "Font files",
                    extensions: ["ttf", "otf", "woff", "woff2"],
                },
            ],
        });

        if (result.canceled || result.filePaths.length === 0) {
            return null;
        }

        const font = importCustomFontFile(result.filePaths[0]) as CustomFont;
        deps.authorizeReadOnlyFile(event.sender.id, font.path);
        return font;
    });

    ipcMain.handle("fonts:listAvailable", async (event) => {
        const fonts = listAvailableLocalFonts();
        for (const font of fonts) {
            deps.authorizeReadOnlyFile(event.sender.id, font.path);
        }
        return fonts;
    });

    ipcMain.handle("dialog:selectEditorBackgroundImage", async (event) => {
        const result = await dialog.showOpenDialog({
            title: "Select editor background image",
            properties: ["openFile"],
            filters: [
                {
                    name: "Images",
                    extensions: [
                        "png",
                        "jpg",
                        "jpeg",
                        "webp",
                        "gif",
                        "bmp",
                        "avif",
                        "svg",
                    ],
                },
            ],
        });

        if (result.canceled || result.filePaths.length === 0) {
            return null;
        }

        return deps.authorizeReadOnlyFile(event.sender.id, result.filePaths[0]);
    });

    ipcMain.handle(
        "dialog:selectPythonVirtualEnv",
        async (event, folderPath?: string | null) => {
            if (folderPath) {
                deps.assertWorkspaceRoot(event.sender.id, folderPath);
            }
            const defaultPath =
                folderPath && fs.existsSync(folderPath)
                    ? folderPath
                    : undefined;
            const result = await dialog.showOpenDialog({
                title: "Select Python virtual environment",
                defaultPath,
                properties: ["openDirectory"],
            });

            if (result.canceled || result.filePaths.length === 0) {
                return null;
            }

            const virtualEnvPath = result.filePaths[0];
            const candidates =
                process.platform === "win32"
                    ? [
                          path.join(virtualEnvPath, "Scripts", "python.exe"),
                          path.join(virtualEnvPath, "Scripts", "python"),
                      ]
                    : [
                          path.join(virtualEnvPath, "bin", "python3"),
                          path.join(virtualEnvPath, "bin", "python"),
                      ];

            const interpreterPath = candidates.find((candidate) =>
                fs.existsSync(candidate),
            );
            if (!interpreterPath) {
                throw new Error(
                    "The selected folder does not look like a Python virtual environment.",
                );
            }

            const resolvedEnvironment = await resolvePythonEnvironmentSelection(
                { virtualEnvPath, interpreterPath },
                folderPath ?? path.dirname(virtualEnvPath),
            );
            return {
                virtualEnvPath: resolvedEnvironment.virtualEnvPath,
                interpreterPath: resolvedEnvironment.interpreterPath,
            };
        },
    );

    ipcMain.handle(
        "settings:getPythonEnvironment",
        async (
            event,
            folderPath?: string | null,
            activeLanguageId?: string,
        ) => {
            if (!folderPath) return EMPTY_PYTHON_WORKSPACE_STATUS;
            deps.assertWorkspaceRoot(event.sender.id, folderPath);

            const settingsPath = getSettingsPath(folderPath);
            const settings = await readSettingsForFolder(folderPath);
            return resolvePythonWorkspaceStatus(
                folderPath,
                settings,
                fs.existsSync(settingsPath),
                activeLanguageId,
            );
        },
    );

    ipcMain.handle(
        "settings:get",
        async (event, folderPath?: string | null) => {
            if (folderPath) {
                deps.assertWorkspaceRoot(event.sender.id, folderPath);
            }
            const settings = await readSettingsForFolder(folderPath);
            for (const font of settings.customFonts) {
                if (fs.existsSync(font.path)) {
                    deps.authorizeReadOnlyFile(event.sender.id, font.path);
                }
            }
            if (
                settings.editor.backgroundImagePath &&
                fs.existsSync(settings.editor.backgroundImagePath)
            ) {
                deps.authorizeReadOnlyFile(
                    event.sender.id,
                    settings.editor.backgroundImagePath,
                );
            }
            const settingsPath = getSettingsPath(folderPath);
            const hasWorkspaceSettings =
                Boolean(folderPath) && fs.existsSync(settingsPath);
            const pythonDetected = folderPath
                ? isPythonWorkspace(folderPath)
                : false;
            const configuredPythonEnvironment =
                getConfiguredPythonEnvironment(settings);
            if (
                folderPath &&
                pythonDetected &&
                (!hasWorkspaceSettings || !configuredPythonEnvironment)
            ) {
                const detected =
                    await detectPythonVirtualEnvForWorkspace(folderPath);
                if (detected.interpreterPath) {
                    // I return the detected environment in the in-memory settings shape so
                    // Settings and Pyright agree immediately, but I do not write it to
                    // axon.json until the user saves. That keeps auto-detection helpful
                    // without silently changing a workspace file just because Settings was
                    // opened.
                    return {
                        ...settings,
                        lsp: {
                            ...settings.lsp,
                            pythonVirtualEnvPath: detected.virtualEnvPath,
                            pythonInterpreterPath: detected.interpreterPath,
                        },
                    };
                }

                if (!hasWorkspaceSettings) {
                    // User settings are global, but Python interpreters are usually tied
                    // to one project. If a previous workspace saved a venv globally, I
                    // clear that value for a new workspace unless this workspace has its
                    // own axon.json. Otherwise switching folders can make Pyright point at
                    // the wrong project's packages and the picker looks broken.
                    return {
                        ...settings,
                        lsp: {
                            ...settings.lsp,
                            pythonVirtualEnvPath: "",
                            pythonInterpreterPath: "",
                        },
                    };
                }
            } else if (folderPath && !hasWorkspaceSettings && !pythonDetected) {
                return {
                    ...settings,
                    lsp: {
                        ...settings.lsp,
                        pythonVirtualEnvPath: "",
                        pythonInterpreterPath: "",
                    },
                };
            }
            if (!folderPath) {
                writeSettingsToDisk(settings, settingsPath);
                writeBootAppearance(
                    settings,
                    await extensionHostService.getState(),
                );
            }
            return settings;
        },
    );

    ipcMain.handle(
        "settings:update",
        async (event, settings: AxonSettings, folderPath?: string | null) => {
            if (folderPath) {
                deps.assertWorkspaceRoot(event.sender.id, folderPath);
            }

            const normalizedSettings = normalizeSettings(settings);
            const appSettings = await readSettingsForFolder(null);
            const effectiveBeforeSave = await readSettingsForFolder(folderPath);
            // A workspace-scoped draft carries the project environment that was
            // loaded from axon.json. Leaving it untouched must not copy that value
            // into the user file, while an explicit environment change has to land
            // somewhere. Comparing the draft with the value that was loaded tells
            // the two cases apart without writing a project file.
            const environmentChanged =
                Boolean(folderPath) &&
                !lspSettingsEqual(
                    normalizedSettings.lsp,
                    effectiveBeforeSave.lsp,
                );
            const savedUserSettings = writeSettingsToDisk(
                environmentChanged
                    ? normalizedSettings
                    : { ...normalizedSettings, lsp: appSettings.lsp },
                getUserSettingsPath(),
            );
            writeBootAppearance(
                savedUserSettings,
                await extensionHostService.getState(),
            );

            // Settings saves belong to the user file. A project file is only created
            // or changed when the user edits it themselves, so a theme save never
            // drops axon.json into the repository.
            const effectiveSettings = await readSettingsForFolder(folderPath);

            for (const session of deps.getActiveLanguageServers()) {
                if (
                    session.id === "python" &&
                    (!folderPath ||
                        path.resolve(session.folderPath) ===
                            path.resolve(folderPath))
                ) {
                    deps.notifyPythonConfigurationForFolder(session.folderPath);
                }
            }
            if (folderPath && isPythonWorkspace(folderPath)) {
                void deps.startPythonLanguageServerForFolder(folderPath);
            }
            if (!AXON_SPOTIFY_CLIENT_ID) {
                const updatedClientId =
                    effectiveSettings.spotify?.clientId ?? "";
                setClientId(updatedClientId);
            }

            // A save is the authoritative disk state. Every other editor window
            // converges to the merged result so tab-mode and window-mode saves stay
            // consistent across multiple windows, without the sender re-applying the
            // write it just performed.
            deps.broadcastSettingsToEditorWindows(
                "settings:changed",
                effectiveSettings,
                event.sender.id,
            );

            return effectiveSettings;
        },
    );

    ipcMain.handle(
        "settings:openWindow",
        (event, folderPath?: string | null) => {
            // The editor that opens Settings may only hand over a workspace it already
            // holds a capability for. The settings renderer receives its own grant from
            // the window controller before the surface loads.
            if (folderPath) {
                deps.assertWorkspaceRoot(event.sender.id, folderPath);
            }
            deps.openSettingsWindow(folderPath ?? null);
        },
    );

    ipcMain.handle("settings:getWorkspace", () => deps.getSettingsWorkspace());

    ipcMain.handle("settings:closeWindow", () => {
        deps.closeSettingsWindow();
    });

    // The dedicated settings window previews every draft change without waiting
    // for the debounced save. Main relays that draft to the editor windows so the
    // shell, Monaco, and terminal mirrors stay live; it never writes the
    // settings file, only the optional boot appearance cache.
    ipcMain.handle("settings:preview", async (event, settings: AxonSettings) => {
        const normalizedSettings = normalizeSettings(settings);
        deps.broadcastSettingsToEditorWindows(
            "settings:preview",
            normalizedSettings,
            event.sender.id,
        );
        // A window opened during the debounce still has to inherit the Glass
        // material and theme the user is looking at right now. The boot cache is
        // not the settings file, so updating it here lets new windows match the
        // live preview without persisting the draft early.
        writeBootAppearance(
            normalizedSettings,
            await extensionHostService.getState(),
        );
    });

    // Actions meant for the editor shell (Language Tools pane, LSP Logs output)
    // are relayed to every editor window; the settings window has no such panels.
    ipcMain.handle(
        "settings:action",
        (
            event,
            action: "openLanguageTools" | "openExtensions" | "viewLogs",
        ) => {
            if (
                action !== "openLanguageTools" &&
                action !== "openExtensions" &&
                action !== "viewLogs"
            ) {
                return;
            }
            deps.broadcastSettingsToEditorWindows(
                "settings:action",
                action,
                event.sender.id,
            );
        },
    );

    ipcMain.handle(
        "settings:ensureFile",
        async (event, folderPath?: string | null, settings?: AxonSettings) => {
            const pathForSettings = getSettingsPath(folderPath);
            // Creating workspace settings is still a filesystem write. Requiring an
            // existing capability here prevents the renderer from turning this helper
            // into an arbitrary-directory authorization primitive. Global settings are
            // main-owned under userData and therefore do not need a workspace grant.
            if (folderPath) {
                deps.assertWorkspaceRoot(event.sender.id, folderPath);
            }
            // The Settings JSON editor tab reads and writes the file through the
            // workspace text APIs. Global settings live outside any approved workspace,
            // so authorize this exact path for the sender or the tab would surface
            // "This file is outside the active workspace" and reject saves.
            deps.authorizeFile(event.sender.id, pathForSettings);
            if (fs.existsSync(pathForSettings)) return pathForSettings;
            if (!folderPath) return pathForSettings;

            const nextSettings =
                settings ?? (await readSettingsForFolder(folderPath));
            writeWorkspaceOverlayToDisk(
                pickWorkspaceOverlay(nextSettings),
                pathForSettings,
            );
            return pathForSettings;
        },
    );
}
