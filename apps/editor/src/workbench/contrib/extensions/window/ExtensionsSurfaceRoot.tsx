/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import {
    normalizeSettings,
    type AxonSettings,
} from "@axon-editor/shared/core/settings";
import {
    type ExtensionState,
    type ExtensionsWindowIntent,
} from "@axon-editor/shared/extensions/extensions";
import { useSurfaceThemeChrome } from "../../../app/lib/glass/useSurfaceThemeChrome";
import { ExtensionsBrowserSurface } from "./components/ExtensionsBrowserSurface";

const WINDOW_DRAG_STYLE = { WebkitAppRegion: "drag" } as CSSProperties;

export default function ExtensionsSurfaceRoot() {
    const [workspaceResolved, setWorkspaceResolved] = useState(false);
    const [folderPath, setFolderPath] = useState<string | null>(null);
    const [settings, setSettings] = useState<AxonSettings | null>(null);
    const [extensionState, setExtensionState] = useState<ExtensionState | null>(
        null,
    );
    const [intent, setIntent] = useState<ExtensionsWindowIntent | null>(null);

    useEffect(() => {
        let cancelled = false;

        const loadWindowContext = async () => {
            try {
                const workspace = window.axon.getExtensionsWorkspace
                    ? await window.axon.getExtensionsWorkspace()
                    : null;
                const pendingIntent = window.axon.consumeExtensionsIntent
                    ? await window.axon.consumeExtensionsIntent()
                    : null;
                if (cancelled) return;
                setFolderPath(workspace);
                setIntent(pendingIntent);
            } catch (error) {
                console.error(
                    "failed to resolve extensions window workspace:",
                    error,
                );
            } finally {
                if (!cancelled) setWorkspaceResolved(true);
            }
        };
        void loadWindowContext();

        const unsubscribeWorkspace = window.axon.onExtensionsWorkspaceChanged?.(
            (nextFolderPath) => {
                setFolderPath(nextFolderPath);
                setSettings(null);
                setExtensionState(null);
            },
        );
        const unsubscribeIntent = window.axon.onExtensionsIntent?.(
            (nextIntent) => {
                setIntent({ ...nextIntent });
            },
        );
        const unsubscribeExtensionState =
            window.axon.onExtensionsStateChanged?.((nextState) => {
                setExtensionState(nextState);
            });
        const unsubscribePreview = window.axon.onSettingsPreview((next) => {
            setSettings(normalizeSettings(next));
        });
        const unsubscribeChanged = window.axon.onSettingsChanged((next) => {
            setSettings(normalizeSettings(next));
        });

        return () => {
            cancelled = true;
            unsubscribeWorkspace?.();
            unsubscribeIntent?.();
            unsubscribeExtensionState?.();
            unsubscribePreview();
            unsubscribeChanged();
        };
    }, []);

    useEffect(() => {
        if (!workspaceResolved) return;
        let cancelled = false;
        Promise.all([
            window.axon.getSettings(folderPath),
            window.axon.listExtensions(folderPath),
        ])
            .then(([loadedSettings, listedExtensions]) => {
                if (cancelled) return;
                setSettings(normalizeSettings(loadedSettings));
                setExtensionState(listedExtensions);
            })
            .catch((error) => {
                console.error("failed to load extensions window:", error);
            });
        return () => {
            cancelled = true;
        };
    }, [folderPath, workspaceResolved]);

    useSurfaceThemeChrome(settings, extensionState);

    const handleClose = () => {
        void window.axon.closeExtensionsWindow?.();
    };

    if (!workspaceResolved || !settings || !extensionState) {
        return (
            <div className="flex h-screen w-full min-h-0 flex-col overflow-hidden bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)]">
                <div
                    className="flex h-9 shrink-0 items-center justify-center border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] select-none"
                    style={WINDOW_DRAG_STYLE}
                    aria-hidden="true"
                >
                    <span className="text-[11px] font-medium uppercase tracking-wide opacity-55">
                        Extensions
                    </span>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center text-[12px] opacity-60">
                    Loading extensions...
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-screen w-full min-h-0 flex-col overflow-hidden bg-[var(--axon-editor-background)] text-[var(--axon-editor-foreground)]">
            <div
                className="flex h-9 shrink-0 items-center justify-center border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] select-none"
                style={WINDOW_DRAG_STYLE}
            >
                <span className="text-[11px] font-medium uppercase tracking-wide opacity-55">
                    Extensions
                </span>
            </div>
            <div className="min-h-0 flex-1">
                <ExtensionsBrowserSurface
                    folderPath={folderPath}
                    extensionState={extensionState}
                    onExtensionsChanged={setExtensionState}
                    intent={intent}
                    onClose={handleClose}
                />
            </div>
        </div>
    );
}
