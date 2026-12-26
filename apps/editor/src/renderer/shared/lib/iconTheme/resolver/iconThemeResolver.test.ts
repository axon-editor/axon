/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import type { ResolvedExtensionIconTheme } from "../../../../../shared/extensions/extensions";
import { createIconThemeResolver } from "./iconThemeResolver";

const assetUrls = {
    "assets/file.svg": "axon://extension/file",
    "assets/typescript.svg": "axon://extension/typescript",
    "assets/declaration.svg": "axon://extension/declaration",
    "assets/package.svg": "axon://extension/package",
    "assets/language.svg": "axon://extension/language",
    "assets/folder.svg": "axon://extension/folder",
    "assets/folder-open.svg": "axon://extension/folder-open",
    "assets/root.svg": "axon://extension/root",
    "assets/root-open.svg": "axon://extension/root-open",
    "assets/docs.svg": "axon://extension/docs",
    "assets/docs-open.svg": "axon://extension/docs-open",
};

const theme = {
    id: "test-icons",
    label: "Test Icons",
    extensionId: "axon.test-icons",
    extensionName: "Test Icons",
    file: "file",
    folder: "folder",
    folderExpanded: "folder-open",
    rootFolder: "root",
    rootFolderExpanded: "root-open",
    fileExtensions: {
        ts: "typescript",
        "d.ts": "declaration",
        broken: "missing-asset",
    },
    fileNames: { "package.json": "package" },
    folderNames: { docs: "docs" },
    folderNamesExpanded: { docs: "docs-open" },
    languageIds: { markdown: "language" },
    iconDefinitions: {
        file: "assets/file.svg",
        typescript: "assets/typescript.svg",
        declaration: "assets/declaration.svg",
        package: "assets/package.svg",
        language: "assets/language.svg",
        folder: "assets/folder.svg",
        "folder-open": "assets/folder-open.svg",
        root: "assets/root.svg",
        "root-open": "assets/root-open.svg",
        docs: "assets/docs.svg",
        "docs-open": "assets/docs-open.svg",
        "missing-asset": "assets/missing.svg",
    },
    hidesExplorerArrows: false,
} satisfies ResolvedExtensionIconTheme;

describe("createIconThemeResolver", () => {
    it("prefers exact file names, then the longest extension match", () => {
        const resolver = createIconThemeResolver(theme, assetUrls);

        expect(resolver.resolveFile("package.json")).toBe(
            "axon://extension/package",
        );
        expect(resolver.resolveFile("types.d.ts")).toBe(
            "axon://extension/declaration",
        );
        expect(resolver.resolveFile("APP.TS")).toBe(
            "axon://extension/typescript",
        );
    });

    it("falls back through language ids, missing assets, and generic icons", () => {
        const resolver = createIconThemeResolver(theme, assetUrls);

        expect(resolver.resolveFile("script.unknown", "MARKDOWN")).toBe(
            "axon://extension/language",
        );
        expect(resolver.resolveFile("file.broken")).toBe(
            "axon://extension/file",
        );
        expect(resolver.resolveFile("unknown")).toBe("axon://extension/file");
    });

    it("resolves named, expanded, root, and generic folders", () => {
        const resolver = createIconThemeResolver(theme, assetUrls);

        expect(resolver.resolveFolder("docs", false)).toBe(
            "axon://extension/docs",
        );
        expect(resolver.resolveFolder("docs", true)).toBe(
            "axon://extension/docs-open",
        );
        expect(resolver.resolveFolder("source", false, true)).toBe(
            "axon://extension/root",
        );
        expect(resolver.resolveFolder("source", true, true)).toBe(
            "axon://extension/root-open",
        );
        expect(resolver.resolveFolder("source", false)).toBe(
            "axon://extension/folder",
        );
        expect(resolver.resolveFolder("source", true)).toBe(
            "axon://extension/folder-open",
        );
    });

    it("falls back to the generic folder when a named asset is missing", () => {
        const resolver = createIconThemeResolver(
            {
                ...theme,
                folderNames: { broken: "missing-asset" },
                folderNamesExpanded: { broken: "missing-asset" },
            },
            assetUrls,
        );

        expect(resolver.resolveFolder("broken", false)).toBe(
            "axon://extension/folder",
        );
        expect(resolver.resolveFolder("broken", true)).toBe(
            "axon://extension/folder-open",
        );
    });
});
