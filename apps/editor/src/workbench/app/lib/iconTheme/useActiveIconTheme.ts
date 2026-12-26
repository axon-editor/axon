/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useMemo } from "react";
import {
    getEnabledExtensionIconThemes,
    resolveExtensionIconTheme,
    type ExtensionState,
} from "../../../../shared/extensions/extensions";
import {
    clearActiveIconTheme,
    installActiveIconTheme,
} from "../../../../renderer/shared/lib/iconTheme/state/activeIconTheme";

interface Options {
    extensionState: ExtensionState | null;
    iconThemeId: string;
}

/**
 * Resolves the selected icon theme from enabled extensions and installs its
 * SVG asset URLs into the synchronous render-helper store. Icons resolve
 * through the same contained extension asset tickets as README media, so the
 * renderer never reads package folders directly and tickets stay bound to one
 * renderer. Paths are minted in one batch per theme change instead of per row.
 */
export const useActiveIconTheme = ({
    extensionState,
    iconThemeId,
}: Options) => {
    const iconThemes = useMemo(
        () => getEnabledExtensionIconThemes(extensionState),
        [extensionState],
    );
    const activeIconTheme = useMemo(
        () => resolveExtensionIconTheme(iconThemes, iconThemeId),
        [iconThemeId, iconThemes],
    );

    useEffect(() => {
        if (!activeIconTheme) {
            // Extension state can briefly be empty while the host reloads.
            // Clearing only when a resolver exists avoids a repaint storm on
            // startup and makes disabling the last icon pack fall back cleanly.
            clearActiveIconTheme();
            return;
        }

        let cancelled = false;
        const assetPaths = [
            ...new Set(Object.values(activeIconTheme.iconDefinitions)),
        ];

        void window.axon
            .getExtensionAssetUrls(activeIconTheme.extensionId, assetPaths)
            .then((result) => {
                // A newer setting change may have started before this IPC
                // response landed; dropping stale results prevents the tree
                // from flashing the previous theme back over the new one.
                if (cancelled) return;
                installActiveIconTheme(
                    activeIconTheme,
                    result.ok ? result.urls : {},
                );
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                console.error("failed to resolve icon theme assets:", error);
                // Installing with no URLs still keeps the selected theme's
                // fallback id around and lets the generic icon path paint
                // instead of leaving stale SVGs from the previous theme.
                installActiveIconTheme(activeIconTheme, {});
            });

        return () => {
            cancelled = true;
        };
    }, [activeIconTheme]);
};
