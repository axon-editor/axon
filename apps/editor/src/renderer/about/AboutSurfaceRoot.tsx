/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Dedicated About window surface. It loads only the theme and extension
// metadata needed to match the active editor chrome, then renders the same
// AboutContent used by the in-app modal. Opening About from the macOS app menu
// should not boot the editor shell just to display a small information window.

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import {
    normalizeSettings,
    type AxonSettings,
} from "@axon-editor/shared/core/settings";
import type { ExtensionState } from "@axon-editor/shared/extensions/extensions";
import type { UpdateInfo } from "@axon-editor/shared/core/updates";
import AboutContent from "../shared/components/about/AboutContent";
import { useSurfaceThemeChrome } from "../../workbench/app/lib/glass/useSurfaceThemeChrome";
import "./aboutWindow.css";

const WINDOW_DRAG_STYLE = { WebkitAppRegion: "drag" } as CSSProperties;

export default function AboutSurfaceRoot() {
    const [settings, setSettings] = useState<AxonSettings | null>(null);
    const [extensionState, setExtensionState] = useState<ExtensionState | null>(
        null,
    );
    const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            window.axon.getSettings(null),
            window.axon.listExtensions(null),
        ])
            .then(([loadedSettings, listedExtensions]) => {
                if (cancelled) return;
                setSettings(normalizeSettings(loadedSettings));
                setExtensionState(listedExtensions);
            })
            .catch((error) => {
                console.error("failed to load about window context:", error);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        window.axon
            .checkForUpdates()
            .then((nextUpdateInfo) => {
                if (!cancelled) setUpdateInfo(nextUpdateInfo);
            })
            .catch((error) => {
                console.error("failed to check for updates:", error);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    useSurfaceThemeChrome(settings, extensionState);

    const handleOpenUpdatePage = () => {
        // The editor window owns the full update install modal. Ask main to route
        // the command there first, and fall back to the release page when no editor
        // window is open to host that modal.
        void window.axon.openUpdateNotes!()
            .then((opened) => {
                if (opened) return;
                return window.axon.openUpdatePage(updateInfo?.releaseUrl);
            })
            .catch((error) => {
                console.error("failed to open update notes:", error);
            });
    };

    if (!settings || !extensionState) {
        return (
            <div className="axon-about-window-surface flex h-screen w-full min-h-0 flex-col overflow-hidden">
                <div
                    className="flex h-9 shrink-0 items-center justify-center border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] select-none"
                    style={WINDOW_DRAG_STYLE}
                >
                    <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--axon-editor-foreground)] opacity-55">
                        About Axon
                    </span>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center text-[12px] text-[var(--axon-editor-foreground)] opacity-70">
                    Loading Axon...
                </div>
            </div>
        );
    }

    return (
        <div className="axon-about-window-surface flex h-screen w-full min-h-0 flex-col overflow-hidden">
            <div
                className="flex h-9 shrink-0 items-center justify-center border-b border-[var(--axon-panel-border)] bg-[var(--axon-toolbar-background)] select-none"
                style={WINDOW_DRAG_STYLE}
            >
                <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--axon-editor-foreground)] opacity-55">
                    About Axon
                </span>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
                <AboutContent
                    updateInfo={updateInfo}
                    onOpenUpdatePage={handleOpenUpdatePage}
                />
            </div>
        </div>
    );
}
