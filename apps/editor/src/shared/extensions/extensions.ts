/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    DEFAULT_ICON_THEME_ID,
    DEFAULT_THEME_ID,
    type ThemeColorToken,
    type ThemeOverride,
} from "../core/settings";
import {
    type ExtensionActionResult as ApiExtensionActionResult,
    type ExtensionAgentContribution,
    type ExtensionAuthor,
    type ExtensionCommandExecutionResult as ApiExtensionCommandExecutionResult,
    type ExtensionCommandContribution,
    type ExtensionContributions,
    type ExtensionContributionRecord,
    type ExtensionContributionRegistry,
    type ExtensionDebuggerProviderContribution,
    type ExtensionIconThemeContribution,
    type ExtensionInfo as ApiExtensionInfo,
    type ExtensionKind,
    type ExtensionLanguageContribution,
    type ExtensionLanguagePackContribution,
    type ExtensionManifest,
    type ExtensionMarketplaceItem,
    type ExtensionMarketplaceState,
    type ExtensionRepository,
    type ExtensionRuntimeRegistration,
    type ExtensionSnippetContribution,
    type ExtensionSource,
    type ExtensionState as ApiExtensionState,
    type ExtensionTaskProviderContribution,
    type ExtensionTerminalProfileContribution,
    type ExtensionThemeContribution,
    type ExtensionThemeDefinition as ApiExtensionThemeDefinition,
    type ExtensionThemeSyntaxStyle,
    type ExtensionViewContribution,
    type ResolvedExtensionIconTheme as ApiResolvedExtensionIconTheme,
    type ResolvedExtensionTheme as ApiResolvedExtensionTheme,
} from "@axon/extension-api";

export const AXON_EXTENSION_SCHEMA =
    "https://axoneditor.com/schemas/extension/v0.1.0.json";
export const AXON_THEME_SCHEMA =
    "https://axoneditor.com/schemas/theme/v0.1.0.json";

export type {
    ExtensionAgentContribution,
    ExtensionAuthor,
    ExtensionCommandContribution,
    ExtensionContributions,
    ExtensionContributionRecord,
    ExtensionContributionRegistry,
    ExtensionDebuggerProviderContribution,
    ExtensionIconThemeContribution,
    ExtensionKind,
    ExtensionLanguageContribution,
    ExtensionLanguagePackContribution,
    ExtensionManifest,
    ExtensionMarketplaceItem,
    ExtensionMarketplaceState,
    ExtensionRepository,
    ExtensionRuntimeRegistration,
    ExtensionSnippetContribution,
    ExtensionSource,
    ExtensionTaskProviderContribution,
    ExtensionTerminalProfileContribution,
    ExtensionThemeContribution,
    ExtensionThemeSyntaxStyle,
    ExtensionViewContribution,
    ApiResolvedExtensionIconTheme as ResolvedExtensionIconTheme,
};

export type ExtensionIconContribution = ExtensionIconThemeContribution;

export interface ExtensionThemeDefinition
    extends Omit<ApiExtensionThemeDefinition, "ui"> {
    ui?: Partial<Record<ThemeColorToken | string, string | null>>;
}

export interface ResolvedExtensionTheme
    extends Omit<ApiResolvedExtensionTheme, "tokens"> {
    tokens: ThemeOverride;
}

export interface ExtensionInfo
    extends Omit<ApiExtensionInfo, "themes" | "iconThemes"> {
    themes: ResolvedExtensionTheme[];
    iconThemes: ApiResolvedExtensionIconTheme[];
}

export interface ExtensionState extends Omit<ApiExtensionState, "extensions"> {
    extensions: ExtensionInfo[];
}

export interface ExtensionsWindowIntent {
    tab?: "installed" | "downloads";
    query?: string;
}

/**
 * Collects the icon themes that are currently usable for the Appearance
 * picker. Icon themes follow the same precedence rule as color themes: later
 * extension sources override earlier ones, and disabled packages cannot leak
 * entries into the picker. Deduplicating by contribution id avoids duplicate
 * rows when a bundled package is also present in a user or workspace source.
 */
export const getEnabledExtensionIconThemes = (
    state: Pick<ExtensionState, "extensions"> | null | undefined,
) => {
    const iconThemesById = new Map<string, ApiResolvedExtensionIconTheme>();
    for (const extension of state?.extensions ?? []) {
        if (!extension.enabled) continue;
        for (const iconTheme of extension.iconThemes ?? []) {
            iconThemesById.set(iconTheme.id, iconTheme);
        }
    }
    return [...iconThemesById.values()];
};

/**
 * Picks the active icon theme with the same fallback chain as color themes.
 * A persisted icon theme id outlives the extension that supplied it, so an
 * uninstalled or disabled pack falls back to Catppuccin to keep the sidebar
 * readable instead of dropping every file icon to the browser placeholder.
 */
export const resolveExtensionIconTheme = (
    iconThemes: readonly ApiResolvedExtensionIconTheme[],
    requestedIconThemeId: string,
) => {
    return (
        iconThemes.find((iconTheme) => iconTheme.id === requestedIconThemeId) ??
        iconThemes.find(
            (iconTheme) => iconTheme.id === DEFAULT_ICON_THEME_ID,
        ) ??
        iconThemes[0] ??
        null
    );
};

export function getEnabledExtensionThemes(
    state: Pick<ExtensionState, "extensions"> | null | undefined,
) {
    const themesById = new Map<string, ResolvedExtensionTheme>();

    // An extension can exist in bundled, workspace, and user sources at the same
    // time. Later sources are the effective override, but flattening every source
    // made Settings render the same theme ID repeatedly and allowed Monaco to
    // redefine it in a different order. Map replacement keeps one stable picker
    // position while ensuring the highest-precedence contribution is the value
    // consumed by the whole renderer.
    for (const extension of state?.extensions ?? []) {
        if (!extension.enabled) continue;
        for (const theme of extension.themes) {
            themesById.set(theme.id, theme);
        }
    }

    return [...themesById.values()];
}

export function resolveExtensionTheme(
    themes: readonly ResolvedExtensionTheme[],
    requestedThemeId: string,
) {
    // A theme ID is persisted longer than any individual extension version. The
    // selected contribution can therefore disappear after an extension is
    // removed, disabled, renamed, or when a newer development build has written
    // settings that an older installed build cannot provide. Axon Black is the
    // stable product fallback; the first loaded contribution is only a final
    // recovery path for a damaged installation where that built-in is missing.
    return (
        themes.find((theme) => theme.id === requestedThemeId) ??
        themes.find((theme) => theme.id === DEFAULT_THEME_ID) ??
        themes[0] ??
        null
    );
}

export interface ExtensionActionResult
    extends Omit<ApiExtensionActionResult, "state"> {
    state: ExtensionState;
}

export interface ExtensionCommandExecutionResult
    extends Omit<ApiExtensionCommandExecutionResult, "state"> {
    state: ExtensionState;
}

export interface ExtensionReadmeResult {
    ok: boolean;
    message: string;
    readme: string | null;
}

export interface ExtensionReadmeAssetUrlsResult {
    ok: boolean;
    message: string;
    // Maps a package-relative path to a renderer-loadable axon://extension URL.
    // README images and icon theme SVGs share this ticket response. Paths that
    // escape the package or do not exist are omitted so one bad asset cannot
    // blank the rest of the README or break every icon in a theme.
    urls: Record<string, string>;
}
