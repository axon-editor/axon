/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ResolvedExtensionIconTheme } from "../../../../../shared/extensions/extensions";

export interface IconThemeResolver {
    resolveFile: (
        filename: string,
        languageId?: string | null,
    ) => string | null;
    resolveFolder: (
        name: string,
        expanded: boolean,
        isRoot?: boolean,
    ) => string | null;
}

const normalizeName = (value: string) => value.trim().toLowerCase();

/**
 * Compiles one resolved icon theme plus its minted asset URLs into synchronous
 * lookup functions for the file tree. VS Code stores icon associations as
 * definition ids and iconPaths separately, so the id-to-URL table is built once
 * when the selected theme changes instead of resolving paths on every visible
 * tree row.
 */
export const createIconThemeResolver = (
    theme: ResolvedExtensionIconTheme,
    assetUrls: Record<string, string>,
): IconThemeResolver => {
    const urlByIconId = new Map<string, string>();
    for (const [iconId, relativePath] of Object.entries(
        theme.iconDefinitions,
    )) {
        const url = assetUrls[relativePath];
        if (url) urlByIconId.set(iconId, url);
    }

    // VS Code gives longer compound extension matches priority, so `.d.ts`
    // must beat `.ts` when a theme defines both. Sorting once here avoids
    // re-sorting hundreds of associations for every rendered filename.
    const extensionEntries = Object.entries(theme.fileExtensions).sort(
        ([left], [right]) => right.length - left.length,
    );
    const resolveIconId = (iconId: string | null | undefined) =>
        iconId ? (urlByIconId.get(iconId) ?? null) : null;

    /**
     * Resolves a file icon with VS Code precedence: exact file name, longest
     * extension match, optional language id, then the theme's generic file icon.
     * A named association whose asset is missing falls through to the generic
     * icon instead of returning null and letting the caller mix two themes.
     */
    const resolveFile = (filename: string, languageId?: string | null) => {
        const normalized = normalizeName(filename);
        const exactUrl = resolveIconId(theme.fileNames[normalized]);
        if (exactUrl) return exactUrl;

        for (const [extension, iconId] of extensionEntries) {
            if (normalized.endsWith(`.${extension}`)) {
                const extensionUrl = resolveIconId(iconId);
                if (extensionUrl) return extensionUrl;
            }
        }

        if (languageId) {
            const languageUrl = resolveIconId(
                theme.languageIds[normalizeName(languageId)],
            );
            if (languageUrl) return languageUrl;
        }

        return resolveIconId(theme.file);
    };

    /**
     * Resolves a folder icon by name and expansion state. Root folders have
     * their own optional slots in VS Code themes; falling back through the
     * regular folder definitions keeps partial themes useful instead of
     * rendering nothing for the workspace root.
     */
    const resolveFolder = (name: string, expanded: boolean, isRoot = false) => {
        const normalized = normalizeName(name);
        const namedIconId = expanded
            ? (theme.folderNamesExpanded[normalized] ??
              theme.folderNames[normalized])
            : theme.folderNames[normalized];
        const namedUrl = resolveIconId(namedIconId);
        if (namedUrl) return namedUrl;

        if (isRoot) {
            const rootIcon = resolveIconId(
                expanded
                    ? (theme.rootFolderExpanded ?? theme.rootFolder)
                    : theme.rootFolder,
            );
            if (rootIcon) return rootIcon;
        }

        return resolveIconId(
            expanded ? (theme.folderExpanded ?? theme.folder) : theme.folder,
        );
    };

    return { resolveFile, resolveFolder };
};
