/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs";
import path from "path";
import {
    type ExtensionIconThemeContribution,
    type ResolvedExtensionIconTheme,
} from "@axon/extension-api";

// Axon icon themes normally point at icon-theme.json, but older bundles pointed
// at the assets directory itself. Checking both keeps installed legacy packages
// loadable while new themes use the standard file contract.
const ICON_THEME_FILE_CANDIDATES = ["icon-theme.json", "iconTheme.json"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Normalizes association maps shared by file extensions, file names, folder
 * names, and language ids. Keys are lowercased because the renderer receives
 * filenames and folder labels in arbitrary casing. Association values are
 * resolved to definition ids while unknown or unsafe assets are skipped.
 */
const normalizeStringMap = (
    value: unknown,
    resolveValue: (entry: string) => string | null,
    stripLeadingDot = false,
) => {
    const result: Record<string, string> = {};
    if (!isRecord(value)) return result;
    for (const [key, entry] of Object.entries(value)) {
        if (typeof entry !== "string") continue;
        const trimmedKey = key.trim().toLowerCase();
        const normalizedKey = stripLeadingDot
            ? trimmedKey.replace(/^\.+/, "")
            : trimmedKey;
        const normalizedValue = resolveValue(entry.trim());
        if (!normalizedKey || !normalizedValue) continue;
        result[normalizedKey] = normalizedValue;
    }
    return result;
};

const normalizeOptionalString = (value: unknown) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
};

/**
 * Resolves the contribution path to one JSON file. A manifest may point at the
 * JSON directly or at the folder containing it, which lets shipped themes and
 * installed packages share one loader without special-casing built-in assets.
 */
const resolveThemeFile = (themePath: string) => {
    if (!fs.existsSync(themePath)) {
        throw new Error("Icon theme path does not exist.");
    }
    if (!fs.statSync(themePath).isDirectory()) return themePath;
    for (const candidate of ICON_THEME_FILE_CANDIDATES) {
        const candidatePath = path.join(themePath, candidate);
        if (fs.existsSync(candidatePath)) return candidatePath;
    }
    throw new Error("Icon theme folder has no icon-theme.json.");
};

/**
 * Resolves one icon asset inside the extension package. Every icon path from
 * a theme file passes through here, so a crafted package cannot use a theme
 * path to read files outside its folder. Missing assets return null and are
 * dropped by the caller instead of leaving broken image tags in every file row.
 */
const resolveContainedAssetPath = (
    baseDirectory: string,
    extensionPath: string,
    assetPath: string,
) => {
    const trimmed = assetPath.trim();
    if (!trimmed) return null;

    const absolutePath = path.resolve(baseDirectory, trimmed);
    const relativePath = path.relative(extensionPath, absolutePath);
    if (
        relativePath === "" ||
        relativePath === ".." ||
        relativePath.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relativePath)
    ) {
        return null;
    }

    let stats: fs.Stats;
    try {
        stats = fs.statSync(absolutePath);
    } catch {
        return null;
    }
    if (!stats.isFile()) return null;
    return relativePath.split(path.sep).join("/");
};

interface NormalizedIconThemeData {
    name: string | null;
    file: string | null;
    folder: string | null;
    folderExpanded: string | null;
    rootFolder: string | null;
    rootFolderExpanded: string | null;
    fileExtensions: Record<string, string>;
    fileNames: Record<string, string>;
    folderNames: Record<string, string>;
    folderNamesExpanded: Record<string, string>;
    languageIds: Record<string, string>;
    iconDefinitions: Record<string, string>;
    hidesExplorerArrows: boolean;
}

/**
 * Normalizes Axon's native icon theme format. Native themes keep association
 * maps as asset filenames relative to `assets.basePath`, which is resolved from
 * the extension root so a theme can live in a subfolder without rewriting its
 * asset paths. Asset paths are deduplicated into definition ids because the
 * renderer shares one synchronous resolver for every loaded icon theme.
 */
const normalizeAxonIconTheme = (
    raw: Record<string, unknown>,
    extensionPath: string,
): NormalizedIconThemeData => {
    const assets = isRecord(raw.assets) ? raw.assets : {};
    const basePath = normalizeOptionalString(assets.basePath) ?? ".";
    const assetDirectory = path.resolve(extensionPath, basePath);
    const iconDefinitions: Record<string, string> = {};
    const idByAssetPath = new Map<string, string>();

    const resolveAsset = (assetPath: string) => {
        const relativePath = resolveContainedAssetPath(
            assetDirectory,
            extensionPath,
            assetPath,
        );
        if (!relativePath) return null;
        const existingId = idByAssetPath.get(relativePath);
        if (existingId) return existingId;
        // The package-relative asset path is also the definition id. Native
        // themes have no authored ids, so reusing the path avoids generating a
        // second lookup table just to translate filenames into opaque keys.
        idByAssetPath.set(relativePath, relativePath);
        iconDefinitions[relativePath] = relativePath;
        return relativePath;
    };
    const resolveOptionalAsset = (value: unknown) =>
        typeof value === "string" ? resolveAsset(value) : null;

    const defaults = isRecord(raw.defaults) ? raw.defaults : {};
    return {
        name: normalizeOptionalString(raw.name),
        file: resolveOptionalAsset(defaults.file),
        folder: resolveOptionalAsset(defaults.folder),
        folderExpanded: resolveOptionalAsset(
            defaults.folderOpen ?? defaults.folderExpanded,
        ),
        rootFolder: resolveOptionalAsset(defaults.rootFolder),
        rootFolderExpanded: resolveOptionalAsset(
            defaults.rootFolderExpanded ?? defaults.rootOpen,
        ),
        // Some themes prefix extension keys with a dot. Stripping it here keeps
        // the resolver's `endsWith(.ext)` rule working for both spellings
        // without a branch on every rendered filename.
        fileExtensions: normalizeStringMap(
            raw.fileExtensions,
            resolveAsset,
            true,
        ),
        fileNames: normalizeStringMap(raw.fileNames, resolveAsset),
        folderNames: normalizeStringMap(raw.folderNames, resolveAsset),
        folderNamesExpanded: normalizeStringMap(
            raw.folderNamesExpanded,
            resolveAsset,
        ),
        languageIds: normalizeStringMap(raw.languageIds, resolveAsset),
        iconDefinitions,
        hidesExplorerArrows: raw.hidesExplorerArrows === true,
    };
};

/**
 * Converts VS Code icon definitions into package-relative asset paths. VS Code
 * resolves relative iconPath values from the icon-theme JSON directory, while
 * packages ported from other editors sometimes write `/icons/...` so the path
 * is rooted at the extension package instead. Both forms stay contained inside
 * the package before renderer code ever sees an icon.
 */
const resolveVSCodeIconDefinitions = (
    rawDefinitions: unknown,
    themeDirectory: string,
    extensionPath: string,
) => {
    const definitions: Record<string, string> = {};
    if (!isRecord(rawDefinitions)) return definitions;

    for (const [iconId, rawDefinition] of Object.entries(rawDefinitions)) {
        const iconPath =
            typeof rawDefinition === "string"
                ? rawDefinition
                : isRecord(rawDefinition) &&
                    typeof rawDefinition.iconPath === "string"
                  ? rawDefinition.iconPath
                  : null;
        if (!iconPath) continue;

        const rootedAtPackage = iconPath.startsWith("/");
        const relativePath = resolveContainedAssetPath(
            rootedAtPackage ? extensionPath : themeDirectory,
            extensionPath,
            rootedAtPackage ? iconPath.replace(/^\/+/, "") : iconPath,
        );
        if (!relativePath) continue;
        definitions[iconId] = relativePath;
    }
    return definitions;
};

/**
 * Normalizes an imported VS Code icon theme at the extension host boundary.
 * The renderer only consumes Axon's resolved icon theme shape, just like Zed
 * color themes are normalized before they reach the renderer. Native Axon
 * themes avoid this adapter, but community imports can keep their original
 * icon-theme.json contract and still participate in the same picker and
 * resolver.
 */
const normalizeVSCodeIconTheme = (
    raw: Record<string, unknown>,
    extensionPath: string,
    themeDirectory: string,
): NormalizedIconThemeData => {
    const passthroughIconId = (value: string) => value.trim() || null;
    return {
        name: null,
        file: normalizeOptionalString(raw.file),
        folder: normalizeOptionalString(raw.folder),
        folderExpanded: normalizeOptionalString(raw.folderExpanded),
        rootFolder: normalizeOptionalString(raw.rootFolder),
        rootFolderExpanded: normalizeOptionalString(raw.rootFolderExpanded),
        fileExtensions: normalizeStringMap(
            raw.fileExtensions,
            passthroughIconId,
            true,
        ),
        fileNames: normalizeStringMap(raw.fileNames, passthroughIconId),
        folderNames: normalizeStringMap(raw.folderNames, passthroughIconId),
        folderNamesExpanded: normalizeStringMap(
            raw.folderNamesExpanded,
            passthroughIconId,
        ),
        languageIds: normalizeStringMap(raw.languageIds, passthroughIconId),
        iconDefinitions: resolveVSCodeIconDefinitions(
            raw.iconDefinitions,
            themeDirectory,
            extensionPath,
        ),
        hidesExplorerArrows: raw.hidesExplorerArrows === true,
    };
};

const extractZedAssetPath = (value: unknown) => {
    if (typeof value === "string") return normalizeOptionalString(value);
    if (isRecord(value)) return normalizeOptionalString(value.path);
    return null;
};

/**
 * Normalizes one Zed icon theme variant. Zed resolves icon paths from the
 * extension package root, even when the theme JSON lives in an icon_themes
 * subfolder, so every path passes through the same containment check before it
 * becomes a package-relative definition id. Zed file_icons are referenced by
 * id from file_stems and file_suffixes, while folder entries carry asset paths
 * directly.
 */
const normalizeZedIconTheme = (
    rawTheme: Record<string, unknown>,
    extensionPath: string,
): NormalizedIconThemeData => {
    const iconDefinitions: Record<string, string> = {};
    const idByAssetPath = new Map<string, string>();
    const resolveAsset = (assetPath: string | null) => {
        if (!assetPath) return null;
        const relativePath = resolveContainedAssetPath(
            extensionPath,
            extensionPath,
            assetPath,
        );
        if (!relativePath) return null;
        const existingId = idByAssetPath.get(relativePath);
        if (existingId) return existingId;
        idByAssetPath.set(relativePath, relativePath);
        iconDefinitions[relativePath] = relativePath;
        return relativePath;
    };

    const fileIconById = new Map<string, string>();
    if (isRecord(rawTheme.file_icons)) {
        for (const [iconId, rawIcon] of Object.entries(rawTheme.file_icons)) {
            const resolvedId = resolveAsset(extractZedAssetPath(rawIcon));
            if (resolvedId) fileIconById.set(iconId, resolvedId);
        }
    }
    const resolveFileIconId = (iconId: string) =>
        fileIconById.get(iconId.trim()) ?? null;

    const directoryIcons = isRecord(rawTheme.directory_icons)
        ? rawTheme.directory_icons
        : {};
    const folderIcon =
        resolveAsset(extractZedAssetPath(directoryIcons.collapsed)) ??
        resolveAsset(extractZedAssetPath(directoryIcons.expanded));
    const folderExpandedIcon =
        resolveAsset(extractZedAssetPath(directoryIcons.expanded)) ??
        folderIcon;

    const folderNames: Record<string, string> = {};
    const folderNamesExpanded: Record<string, string> = {};
    if (isRecord(rawTheme.named_directory_icons)) {
        for (const [name, rawIcon] of Object.entries(
            rawTheme.named_directory_icons,
        )) {
            const normalizedName = name.trim().toLowerCase();
            if (!normalizedName || !isRecord(rawIcon)) continue;
            const collapsed = resolveAsset(
                extractZedAssetPath(rawIcon.collapsed),
            );
            const expanded = resolveAsset(
                extractZedAssetPath(rawIcon.expanded),
            );
            if (collapsed) folderNames[normalizedName] = collapsed;
            if (expanded) {
                folderNamesExpanded[normalizedName] = expanded;
            } else if (collapsed) {
                folderNamesExpanded[normalizedName] = collapsed;
            }
        }
    }

    return {
        name: normalizeOptionalString(rawTheme.name),
        file: resolveAsset(
            extractZedAssetPath(
                isRecord(rawTheme.file_icons)
                    ? rawTheme.file_icons.default
                    : null,
            ),
        ),
        folder: folderIcon,
        folderExpanded: folderExpandedIcon,
        rootFolder: folderIcon,
        rootFolderExpanded: folderExpandedIcon,
        fileExtensions: normalizeStringMap(
            rawTheme.file_suffixes,
            resolveFileIconId,
            true,
        ),
        fileNames: normalizeStringMap(rawTheme.file_stems, resolveFileIconId),
        folderNames,
        folderNamesExpanded,
        languageIds: {},
        iconDefinitions,
        hidesExplorerArrows: rawTheme.hidesExplorerArrows === true,
    };
};

const createResolvedIconTheme = (
    extensionId: string,
    extensionName: string,
    id: string,
    label: string,
    normalized: NormalizedIconThemeData,
): ResolvedExtensionIconTheme => {
    if (Object.keys(normalized.iconDefinitions).length === 0) {
        throw new Error("Icon theme contains no usable icon definitions.");
    }
    return {
        id,
        label,
        extensionId,
        extensionName,
        file: normalized.file,
        folder: normalized.folder,
        folderExpanded: normalized.folderExpanded,
        rootFolder: normalized.rootFolder,
        rootFolderExpanded: normalized.rootFolderExpanded,
        fileExtensions: normalized.fileExtensions,
        fileNames: normalized.fileNames,
        folderNames: normalized.folderNames,
        folderNamesExpanded: normalized.folderNamesExpanded,
        languageIds: normalized.languageIds,
        iconDefinitions: normalized.iconDefinitions,
        hidesExplorerArrows: normalized.hidesExplorerArrows,
    };
};

/**
 * Reads an Axon-native, VS Code-compatible, or Zed icon theme into the
 * normalized shape shared by the extension host and renderer. Zed collections
 * can contain dark and light variants in one file, so this returns every
 * resolved variant instead of forcing the manifest to duplicate paths. Icon
 * paths are package relative because the renderer requests asset tickets
 * rather than touching the filesystem directly. Throws when the JSON is
 * unusable so extension discovery records a visible error instead of
 * activating a pack that paints broken icons.
 */
export const readExtensionIconThemes = async (
    extensionId: string,
    extensionName: string,
    contribution: ExtensionIconThemeContribution,
    themePath: string,
    extensionPath: string,
): Promise<ResolvedExtensionIconTheme[]> => {
    const iconThemePath = resolveThemeFile(themePath);
    const raw = JSON.parse(
        await fs.promises.readFile(iconThemePath, "utf-8"),
    ) as unknown;
    if (!isRecord(raw)) {
        throw new Error("Icon theme JSON must be an object.");
    }

    const contributionId = normalizeOptionalString(contribution.id);
    const contributionLabel = normalizeOptionalString(contribution.label);
    const baseId =
        contributionId ?? contributionLabel ?? `${extensionId}-icons`;

    if (Array.isArray(raw.themes)) {
        const zedThemes = raw.themes.filter(isRecord);
        if (zedThemes.length === 0) {
            throw new Error("Icon theme JSON contains no themes.");
        }
        return zedThemes.map((zedTheme, index) => {
            const normalized = normalizeZedIconTheme(zedTheme, extensionPath);
            const id =
                zedThemes.length === 1 ? baseId : `${baseId}-${index + 1}`;
            return createResolvedIconTheme(
                extensionId,
                extensionName,
                id,
                normalized.name ?? contributionLabel ?? baseId ?? extensionName,
                normalized,
            );
        });
    }

    const themeDirectory = path.dirname(iconThemePath);
    // VS Code themes declare iconDefinitions while Axon native themes map
    // directly to asset files under assets.basePath. Detecting the shape here
    // lets imported community packages keep their original JSON while the
    // renderer still receives one resolved theme contract.
    const normalized = isRecord(raw.iconDefinitions)
        ? normalizeVSCodeIconTheme(raw, extensionPath, themeDirectory)
        : normalizeAxonIconTheme(raw, extensionPath);
    return [
        createResolvedIconTheme(
            extensionId,
            extensionName,
            baseId,
            contributionLabel ?? normalized.name ?? baseId ?? extensionName,
            normalized,
        ),
    ];
};
