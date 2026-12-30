/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useRef } from "react";
import { type AppGlassMode } from "../../../../shared/core/settings";

// macOS allocates the native vibrancy layer after the window exists when Glass
// is enabled at runtime. The main process invalidates the surface as soon as it
// enables that material, but the renderer may not have painted the Glass class
// and variables yet. A second invalidation after the first Glass frame commits
// gives Chromium a clean surface for the workbench cards and popup backdrops
// instead of letting them sample the old opaque frame. Secondary windows and
// editor windows that wait for settings hydration also mount before their first
// active Glass mode, so an unknown previous mode must take the same path.
function scheduleGlassSurfaceRefresh() {
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            void window.axon.refreshWindowGlass().catch((error) => {
                console.warn(
                    "failed to refresh the native glass surface:",
                    error,
                );
            });
        });
    });
}

export function useNativeGlassSurface(
    mode: AppGlassMode | null,
    opaqueBackground: string,
    appearance: "light" | "dark",
) {
    const previousMode = useRef<AppGlassMode | null>(null);

    useEffect(() => {
        if (!mode) return;

        const glassActive = mode !== "off";
        // A window that mounts straight into Glass has no painted Glass frame
        // yet, and one that mounts with mode null has not sent anything to main.
        // Both need the post-frame invalidation just like an off-to-on toggle.
        const hadActiveGlass =
            previousMode.current !== null && previousMode.current !== "off";
        const needsSurfaceRefresh = glassActive && !hadActiveGlass;
        previousMode.current = mode;

        document.documentElement.classList.toggle(
            "axon-native-glass",
            glassActive,
        );

        const synchronize = window.axon
            .setWindowGlass(mode, opaqueBackground, appearance)
            .catch((error) => {
                console.warn(
                    "failed to synchronize native window glass:",
                    error,
                );
            });

        if (needsSurfaceRefresh) {
            void synchronize.then(scheduleGlassSurfaceRefresh);
        }

        return () => {
            document.documentElement.classList.remove("axon-native-glass");
        };
    }, [appearance, mode, opaqueBackground]);
}
