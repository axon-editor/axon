/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useMemo } from "react";
import type { AxonSettings } from "@axon-editor/shared/core/settings";
import {
    getEnabledExtensionThemes,
    type ExtensionState,
} from "@axon-editor/shared/extensions/extensions";
import {
    createThemeCssVariables,
    resolveThemeTokens,
} from "@axon-editor/renderer/shared/lib/theme/themeTokens";
import { resolveActiveTheme } from "@axon-editor/renderer/shared/themes/syntax/tokenThemes";
import { useNativeGlassSurface } from "@axon-editor/renderer/shared/lib/glass/useNativeGlassSurface";
import { createGlassThemeCssVariables } from "./glassTheme";

// Every secondary window (Settings, Terminal, About) needs the same resolved
// theme CSS variables and native glass synchronization as the editor shell. I
// keep that pipeline here instead of copying it into each surface so a new
// theme token or glass fix reaches all windows at once.
export function useSurfaceThemeChrome(
    settings: AxonSettings | null,
    extensionState: ExtensionState | null,
) {
    const extensionThemes = useMemo(
        () => getEnabledExtensionThemes(extensionState),
        [extensionState],
    );

    const activeTheme = useMemo(
        () =>
            settings
                ? resolveActiveTheme(settings.editor.themeId, extensionThemes)
                : null,
        [extensionThemes, settings],
    );

    const themeTokens = useMemo(
        () => (settings ? resolveThemeTokens(settings, extensionThemes) : null),
        [extensionThemes, settings],
    );

    const appThemeCssVariables = useMemo(() => {
        if (!settings || !activeTheme || !themeTokens) return null;
        const themeCssVariables = createThemeCssVariables(
            themeTokens,
            activeTheme.appearance,
        );
        if (settings.editor.appGlassMode === "off") return themeCssVariables;

        return createGlassThemeCssVariables(
            themeCssVariables,
            themeTokens,
            activeTheme.appearance,
            settings.editor.appBackgroundOpacity,
            settings.editor.appBackgroundBlur,
        );
    }, [activeTheme, settings, themeTokens]);

    useNativeGlassSurface(
        settings?.editor.appGlassMode ?? null,
        themeTokens?.background ?? "",
        activeTheme?.appearance ?? "dark",
    );

    useEffect(() => {
        if (!appThemeCssVariables) return;

        // Secondary windows mount their own React roots, so the variables must
        // live on document roots rather than a single app container. That also
        // keeps portal menus and tooltips themed when they attach to body.
        const roots = [document.documentElement, document.body];
        const variableEntries = Object.entries(appThemeCssVariables).filter(
            (entry): entry is [string, string] =>
                entry[0].startsWith("--axon-") && typeof entry[1] === "string",
        );
        roots.forEach((root) => {
            variableEntries.forEach(([name, value]) => {
                root.style.setProperty(name, value);
            });
        });

        return () => {
            roots.forEach((root) => {
                variableEntries.forEach(([name]) => {
                    root.style.removeProperty(name);
                });
            });
        };
    }, [appThemeCssVariables]);

    return {
        extensionThemes,
        activeTheme,
        themeTokens,
        appThemeCssVariables,
    };
}
