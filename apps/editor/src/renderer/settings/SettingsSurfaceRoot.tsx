/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Full-screen settings surface used by the dedicated Settings window. It is a
// self-contained mount that mirrors what AxonApp's useAppDerivedState does for
// the editor shell - resolve theme tokens, apply CSS variables, and sync native
// glass - but only for the SettingsTab, so the settings window never boots
// Monaco or the editor services. Preview applies locally AND broadcasts to the
// editor windows through the main process, while save delegates the disk write
// (and the settings:changed convergence broadcast) to main.

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
    normalizeSettings,
    type AxonSettings,
} from "@axon-editor/shared/core/settings";
import type { ExtensionState } from "@axon-editor/shared/extensions/extensions";
import SettingsTab from "@axon-builtin-settings/settings/SettingsTab";
import { useSurfaceThemeChrome } from "../../workbench/app/lib/glass/useSurfaceThemeChrome";

export default function SettingsSurfaceRoot() {
    const [folderPath, setFolderPath] = useState<string | null>(null);
    const [workspaceResolved, setWorkspaceResolved] = useState(false);
    const [settings, setSettings] = useState<AxonSettings | null>(null);
    const [extensionState, setExtensionState] = useState<ExtensionState | null>(
        null,
    );
    const [availableFonts, setAvailableFonts] = useState<
        AxonSettings["customFonts"]
    >([]);
    const folderPathRef = useRef<string | null>(null);

    // The dedicated window is shared by every editor window, so main owns the
    // current scope. A change arrives as settings:workspace instead of a reload,
    // which keeps the window (and its theme) alive while it rebinds.
    const applyWorkspace = useCallback((nextFolderPath: string | null) => {
        if (folderPathRef.current === nextFolderPath) return;
        folderPathRef.current = nextFolderPath;
        setFolderPath(nextFolderPath);
        setSettings(null);
        setExtensionState(null);
    }, []);

    useEffect(() => {
        let cancelled = false;
        window.axon.getSettingsWorkspace!()
            .then((workspace) => {
                if (cancelled) return;
                applyWorkspace(workspace);
                setWorkspaceResolved(true);
            })
            .catch((error) => {
                console.error("failed to resolve settings workspace:", error);
                if (!cancelled) setWorkspaceResolved(true);
            });

        const unsubscribe = window.axon.onSettingsWorkspaceChanged!(
            (workspace) => applyWorkspace(workspace),
        );
        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [applyWorkspace]);

    useEffect(() => {
        if (!workspaceResolved) return;

        let cancelled = false;
        Promise.all([
            window.axon.getSettings(folderPath),
            window.axon.listAvailableFonts(),
            window.axon.listExtensions(folderPath),
        ])
            .then(([loadedSettings, fonts, listedExtensions]) => {
                if (cancelled) return;
                setSettings(normalizeSettings(loadedSettings));
                setAvailableFonts(fonts);
                setExtensionState(listedExtensions);
            })
            .catch((error) => {
                console.error("failed to load settings surface:", error);
            });
        return () => {
            cancelled = true;
        };
    }, [folderPath, workspaceResolved]);

    useEffect(() => {
        const unsubscribe = window.axon.onExtensionsStateChanged?.(
            (nextState) => setExtensionState(nextState),
        );
        return () => unsubscribe?.();
    }, []);

    useSurfaceThemeChrome(settings, extensionState);

    // These two identities must stay stable for SettingsTab's effects to behave:
    // the preview and auto-save debounce timers depend on them, and a new arrow
    // on every render makes each setSettings re-render cancel and re-arm the
    // debounce (and re-fire the preview timer), so the window would keep painting
    // "Saving settings..." while the save never happens. setSettings is stable,
    // and folderPath only changes when the scope switch remounts the tab.
    const onPreview = useCallback(
        (nextSettings: AxonSettings) => {
            setSettings(normalizeSettings(nextSettings));
            void window.axon.previewSettings!(nextSettings);
        },
        [setSettings],
    );
    const onSave = useCallback(
        (nextSettings: AxonSettings) => {
            return window.axon
                .updateSettings(nextSettings, folderPath)
                .then((saved) => {
                    // Main is the disk authority and broadcasts settings:changed to the
                    // editor windows; this window converges to the returned value so
                    // the "saved" state reflects exactly what was written.
                    setSettings(normalizeSettings(saved));
                    return true;
                });
        },
        [folderPath, setSettings],
    );

    if (!settings || !extensionState) {
        return (
            <div className="flex h-screen w-full min-h-0 flex-col overflow-hidden">
                <div
                    className="flex h-9 shrink-0 items-center border-b border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)]"
                    style={{ WebkitAppRegion: "drag" } as CSSProperties}
                    aria-hidden="true"
                />
                <div className="flex min-h-0 flex-1 items-center justify-center bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)]">
                    Loading settings...
                </div>
            </div>
        );
    }

    // The settings window keeps a full-width drag strip across its top because
    // the static settings.html strip only lives until React mounts. Without this
    // region, the hidden-inset titlebar leaves the window immovable (and the
    // macOS traffic lights / Windows caption overlay, which both own the top
    // 36px, overlap whatever widget sits there). Rendering it in the loading
    // branch too keeps the window draggable for the whole startup.
    return (
        <div className="flex h-screen w-full min-h-0 flex-col overflow-hidden">
            <div
                className="flex h-9 shrink-0 items-center border-b border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)]"
                style={{ WebkitAppRegion: "drag" } as CSSProperties}
                aria-hidden="true"
            />
            <div className="min-h-0 flex-1">
                <SettingsTab
                    // A scope switch must remount the tab so its draft, search, and
                    // auto-save timers start from the newly loaded settings instead of
                    // carrying the previous workspace's edits across.
                    key={folderPath ?? "user"}
                    folderPath={folderPath}
                    language="plaintext"
                    availableFonts={availableFonts}
                    extensionState={extensionState}
                    settings={settings}
                    onCloseTab={() => {
                        void window.axon.closeSettingsWindow!();
                    }}
                    onPreview={onPreview}
                    onSave={onSave}
                    onOpenExtensions={() => {
                        void window.axon.openExtensionsWindow!(folderPath, {
                            tab: "downloads",
                            query: "icon",
                        });
                    }}
                    onOpenLanguageTools={() => {
                        void window.axon.sendSettingsAction!(
                            "openLanguageTools",
                        );
                    }}
                    onViewLogs={() => {
                        void window.axon.sendSettingsAction!("viewLogs");
                    }}
                />
            </div>
        </div>
    );
}
