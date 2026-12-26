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
 * Reads an Axon icon theme into the normalized shape shared by the extension
 * host and renderer. Icon paths are package relative because the renderer
 * requests asset tickets rather than touching the filesystem directly. Throws
 * when the JSON is unusable so extension discovery records a visible error
 * instead of activating a pack that paints broken icons.
 */
export const readExtensionIconTheme = async (
    extensionId: string,
    extensionName: string,
    contribution: ExtensionIconThemeContribution,
    themePath: string,
    extensionPath: string,
): Promise<ResolvedExtensionIconTheme> => {
    const iconThemePath = resolveThemeFile(themePath);
    const raw = JSON.parse(
        await fs.promises.readFile(iconThemePath, "utf-8"),
    ) as unknown;
    if (!isRecord(raw)) {
        throw new Error("Icon theme JSON must be an object.");
    }

    const normalized = normalizeAxonIconTheme(raw, extensionPath);
    // A theme with zero usable definitions would replace the visible icons
    // with broken fallbacks, so surfacing it as an extension error is clearer
    // than silently activating an empty pack.
    if (Object.keys(normalized.iconDefinitions).length === 0) {
        throw new Error("Icon theme contains no usable icon definitions.");
    }

    const contributionId = normalizeOptionalString(contribution.id);
    const contributionLabel = normalizeOptionalString(contribution.label);
    return {
        id: contributionId ?? contributionLabel ?? `${extensionId}-icons`,
        label:
            contributionLabel ??
            normalized.name ??
            contributionId ??
            extensionName,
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
