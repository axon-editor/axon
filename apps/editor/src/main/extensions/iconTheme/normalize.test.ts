/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readExtensionIconThemes } from "./normalize";

const builtinIconsRoot = path.resolve(
    process.cwd(),
    "..",
    "..",
    "extensions",
    "builtin",
    "icons",
);

const builtinPacks = [
    {
        extensionId: "axon.catppuccin-icons",
        extensionName: "Catppuccin Icons",
        contributionId: "catppuccin-icons",
        label: "Catppuccin Icons",
        folder: "catppuccin",
    },
    {
        extensionId: "axon.minimal-icons",
        extensionName: "Minimal Icons",
        contributionId: "minimal-icons",
        label: "Minimal Icons",
        folder: "minimal",
    },
    {
        extensionId: "axon.ghosty-icons",
        extensionName: "Ghosty Icons",
        contributionId: "ghosty-icons",
        label: "Ghosty Icons",
        folder: "ghosty",
    },
] as const;

describe("readExtensionIconThemes", () => {
    it.each(builtinPacks)(
        "loads the bundled $label pack with every referenced asset present",
        async ({
            extensionId,
            extensionName,
            contributionId,
            label,
            folder,
        }) => {
            const extensionPath = path.join(builtinIconsRoot, folder);
            const [theme] = await readExtensionIconThemes(
                extensionId,
                extensionName,
                {
                    id: contributionId,
                    label,
                    path: "./icon-theme.json",
                },
                path.join(extensionPath, "icon-theme.json"),
                extensionPath,
            );

            expect(theme.id).toBe(contributionId);
            expect(theme.label).toBe(label);
            expect(theme.file).not.toBeNull();
            expect(theme.folder).not.toBeNull();
            expect(theme.folderExpanded).not.toBeNull();

            const definitionIds = new Set(Object.keys(theme.iconDefinitions));
            for (const definitionPath of Object.values(theme.iconDefinitions)) {
                expect(
                    fs.existsSync(path.join(extensionPath, definitionPath)),
                ).toBe(true);
            }

            const referencedIds = [
                theme.file,
                theme.folder,
                theme.folderExpanded,
                theme.rootFolder,
                theme.rootFolderExpanded,
                ...Object.values(theme.fileExtensions),
                ...Object.values(theme.fileNames),
                ...Object.values(theme.folderNames),
                ...Object.values(theme.folderNamesExpanded),
                ...Object.values(theme.languageIds),
            ].filter((value): value is string => value !== null);
            for (const iconId of referencedIds) {
                expect(definitionIds.has(iconId)).toBe(true);
            }
        },
    );

    it("normalizes native Axon icon themes relative to assets.basePath", async () => {
        const extensionPath = fs.mkdtempSync(
            path.join(os.tmpdir(), "axon-native-icon-theme-"),
        );
        const assetsDirectory = path.join(extensionPath, "icons", "assets");
        fs.mkdirSync(assetsDirectory, { recursive: true });
        for (const fileName of [
            "file.svg",
            "folder.svg",
            "folder-open.svg",
            "ts.svg",
            "docs.svg",
        ]) {
            fs.writeFileSync(path.join(assetsDirectory, fileName), "<svg/>");
        }
        const themePath = path.join(extensionPath, "icons", "theme.json");
        fs.writeFileSync(
            themePath,
            JSON.stringify({
                $schema:
                    "https://axoneditor.com/schemas/icon-theme/v0.1.0.json",
                name: "Native Icons",
                appearance: "dark",
                assets: { basePath: "icons/assets" },
                defaults: {
                    file: "file.svg",
                    folder: "folder.svg",
                    folderOpen: "folder-open.svg",
                },
                fileExtensions: {
                    ".TS": "ts.svg",
                    broken: "missing.svg",
                    escaped: "../../../../etc/passwd",
                },
                fileNames: { "package.json": "file.svg" },
                folderNames: { docs: "docs.svg" },
                languageIds: { Markdown: "ts.svg" },
            }),
        );

        try {
            const [theme] = await readExtensionIconThemes(
                "axon.native-icons",
                "Native Icons",
                { path: "./icons/theme.json" },
                themePath,
                extensionPath,
            );

            expect(theme.id).toBe("axon.native-icons-icons");
            expect(theme.label).toBe("Native Icons");
            expect(theme.iconDefinitions[theme.file!]).toBe(
                "icons/assets/file.svg",
            );
            expect(theme.iconDefinitions[theme.fileExtensions.ts]).toBe(
                "icons/assets/ts.svg",
            );
            expect(theme.fileExtensions.broken).toBeUndefined();
            expect(theme.fileExtensions.escaped).toBeUndefined();
            expect(theme.fileNames["package.json"]).toBe(theme.file);
            expect(theme.folderNames.docs).toBeTruthy();
            expect(theme.iconDefinitions[theme.folderNames.docs]).toBe(
                "icons/assets/docs.svg",
            );
            expect(theme.iconDefinitions[theme.folderExpanded!]).toBe(
                "icons/assets/folder-open.svg",
            );
            expect(theme.iconDefinitions[theme.languageIds.markdown]).toBe(
                "icons/assets/ts.svg",
            );
            expect(theme.rootFolder).toBeNull();
        } finally {
            fs.rmSync(extensionPath, { recursive: true, force: true });
        }
    });

    it("imports VS Code icon themes with relative and package-root asset paths", async () => {
        const extensionPath = fs.mkdtempSync(
            path.join(os.tmpdir(), "axon-vscode-icon-theme-"),
        );
        const iconsDirectory = path.join(extensionPath, "icons");
        fs.mkdirSync(iconsDirectory, { recursive: true });
        for (const fileName of ["file.svg", "folder.svg", "ts.svg"]) {
            fs.writeFileSync(path.join(iconsDirectory, fileName), "<svg/>");
        }
        const themePath = path.join(extensionPath, "icon-theme.json");
        fs.writeFileSync(
            themePath,
            JSON.stringify({
                file: "default-file",
                folder: "default-folder",
                fileExtensions: { ".TS": "typescript" },
                fileNames: { "README.md": "typescript" },
                folderNames: { Docs: "default-folder" },
                languageIds: { Markdown: "typescript" },
                iconDefinitions: {
                    "default-file": { iconPath: "/icons/file.svg" },
                    "default-folder": { iconPath: "icons/folder.svg" },
                    typescript: { iconPath: "/icons/ts.svg" },
                    escaped: { iconPath: "/../outside.svg" },
                },
            }),
        );

        try {
            const [theme] = await readExtensionIconThemes(
                "axon.vscode-icons",
                "VS Code Icons",
                {
                    id: "vscode-icons",
                    label: "VS Code Icons",
                    path: "icon-theme.json",
                },
                themePath,
                extensionPath,
            );

            expect(theme.fileExtensions.ts).toBe("typescript");
            expect(theme.iconDefinitions[theme.file!]).toBe("icons/file.svg");
            expect(theme.iconDefinitions[theme.folder!]).toBe(
                "icons/folder.svg",
            );
            expect(theme.iconDefinitions.typescript).toBe("icons/ts.svg");
            expect(theme.iconDefinitions.escaped).toBeUndefined();
            expect(theme.fileNames["readme.md"]).toBe("typescript");
            expect(theme.folderNames.docs).toBe("default-folder");
            expect(theme.languageIds.markdown).toBe("typescript");
        } finally {
            fs.rmSync(extensionPath, { recursive: true, force: true });
        }
    });

    it("imports every Zed icon theme variant from one collection", async () => {
        const extensionPath = fs.mkdtempSync(
            path.join(os.tmpdir(), "axon-zed-icon-theme-"),
        );
        const darkDirectory = path.join(extensionPath, "icons", "dark");
        const lightDirectory = path.join(extensionPath, "icons", "light");
        fs.mkdirSync(darkDirectory, { recursive: true });
        fs.mkdirSync(lightDirectory, { recursive: true });
        for (const directory of [darkDirectory, lightDirectory]) {
            for (const fileName of ["file.svg", "folder.svg", "ts.svg"]) {
                fs.writeFileSync(path.join(directory, fileName), "<svg/>");
            }
        }
        const themePath = path.join(
            extensionPath,
            "icon_themes",
            "air-icons.json",
        );
        fs.mkdirSync(path.dirname(themePath), { recursive: true });
        fs.writeFileSync(
            themePath,
            JSON.stringify({
                name: "Air Icons",
                themes: ["dark", "light"].map((appearance) => ({
                    name: `Air Icons ${appearance}`,
                    appearance,
                    directory_icons: {
                        collapsed: `./icons/${appearance}/folder.svg`,
                        expanded: `./icons/${appearance}/folder.svg`,
                    },
                    named_directory_icons: {
                        src: {
                            collapsed: `./icons/${appearance}/folder.svg`,
                            expanded: `./icons/${appearance}/folder.svg`,
                        },
                    },
                    file_icons: {
                        default: {
                            path: `./icons/${appearance}/file.svg`,
                        },
                        typescript: {
                            path: `./icons/${appearance}/ts.svg`,
                        },
                    },
                    file_stems: { "package.json": "typescript" },
                    file_suffixes: { ".TS": "typescript" },
                })),
            }),
        );

        try {
            const themes = await readExtensionIconThemes(
                "axon.air-icons",
                "Air Icons",
                {
                    id: "air-icons",
                    label: "Air Icons",
                    path: "icon_themes/air-icons.json",
                },
                themePath,
                extensionPath,
            );

            expect(themes).toHaveLength(2);
            expect(themes.map((theme) => theme.label)).toEqual([
                "Air Icons dark",
                "Air Icons light",
            ]);
            expect(themes.map((theme) => theme.id)).toEqual([
                "air-icons-1",
                "air-icons-2",
            ]);
            expect(themes[0].fileExtensions.ts).toBe("icons/dark/ts.svg");
            expect(themes[0].iconDefinitions[themes[0].file!]).toBe(
                "icons/dark/file.svg",
            );
            expect(themes[0].iconDefinitions[themes[0].folder!]).toBe(
                "icons/dark/folder.svg",
            );
            expect(themes[0].iconDefinitions[themes[0].folderNames.src]).toBe(
                "icons/dark/folder.svg",
            );
            expect(themes[1].iconDefinitions[themes[1].file!]).toBe(
                "icons/light/file.svg",
            );
        } finally {
            fs.rmSync(extensionPath, { recursive: true, force: true });
        }
    });

    it("throws when no icon definitions survive validation", async () => {
        const extensionPath = fs.mkdtempSync(
            path.join(os.tmpdir(), "axon-icon-theme-empty-"),
        );
        const themePath = path.join(extensionPath, "icon-theme.json");
        fs.writeFileSync(
            themePath,
            JSON.stringify({
                assets: { basePath: "./assets" },
                defaults: {
                    file: "missing.svg",
                    folder: "../outside.svg",
                },
                fileExtensions: { ts: "../../outside.svg" },
            }),
        );

        try {
            await expect(
                readExtensionIconThemes(
                    "axon.empty-icons",
                    "Empty Icons",
                    { path: "./icon-theme.json" },
                    themePath,
                    extensionPath,
                ),
            ).rejects.toThrow("no usable icon definitions");
        } finally {
            fs.rmSync(extensionPath, { recursive: true, force: true });
        }
    });
});
