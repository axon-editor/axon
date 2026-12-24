/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    MANAGED_LANGUAGE_TOOL_CATALOG,
    findManagedLanguageToolAssetName,
    getManagedLanguageToolCatalogEntry,
    getManagedLanguageToolForLanguage,
} from "./catalog";

describe("managed language tool catalog", () => {
    it("recommends Protols only for Protocol Buffers documents", () => {
        expect(getManagedLanguageToolForLanguage("proto")?.id).toBe("proto");
        expect(getManagedLanguageToolForLanguage("PROTO")?.id).toBe("proto");
        expect(getManagedLanguageToolForLanguage("xml")?.id).toBe("xml");
    });

    it("defines exact platform assets for stable upstream names", () => {
        const protols = getManagedLanguageToolCatalogEntry("proto");
        expect(protols?.assetNames["darwin-arm64"]).toBe(
            "protols-aarch64-apple-darwin.tar.gz",
        );
        expect(protols?.assetNames["win32-x64"]).toBe(
            "protols-x86_64-pc-windows-msvc.zip",
        );
    });

    it("limits versioned release matching to reviewed platform patterns", () => {
        const clangd = getManagedLanguageToolCatalogEntry("cpp");
        if (!clangd) throw new Error("clangd catalog entry is missing");

        expect(
            findManagedLanguageToolAssetName(
                clangd,
                [
                    "clangd-mac-21.1.2.zip",
                    "clangd-linux-21.1.2.zip",
                    "source.zip",
                ],
                "darwin-arm64",
            ),
        ).toBe("clangd-mac-21.1.2.zip");
    });

    it("keeps Go out of managed downloads because gopls is packaged", () => {
        expect(getManagedLanguageToolForLanguage("go")).toBeNull();
    });

    it("pins every GitHub platform asset to a reviewed checksum", () => {
        for (const entry of MANAGED_LANGUAGE_TOOL_CATALOG) {
            if (
                !entry.repository ||
                entry.pinnedGithubAsset ||
                entry.pinnedGithubAssets ||
                entry.pinnedHttpsAssets
            )
                continue;
            expect(entry.githubTag, entry.id).toBeTruthy();
            const platformKeys = new Set([
                ...Object.keys(entry.assetNames),
                ...Object.keys(entry.assetPatterns ?? {}),
            ]);
            for (const platformKey of platformKeys) {
                expect(
                    entry.expectedSha256ByPlatform?.[platformKey],
                    `${entry.id}:${platformKey}`,
                ).toMatch(/^[a-f0-9]{64}$/);
            }
        }
    });

    it("pins direct HTTPS archives with bounded sizes and SHA-256 checksums", () => {
        for (const entry of MANAGED_LANGUAGE_TOOL_CATALOG) {
            for (const [platform, asset] of Object.entries(
                entry.pinnedHttpsAssets ?? {},
            )) {
                if (!asset)
                    throw new Error(`${entry.id}:${platform} is missing`);
                expect(asset.sha256, `${entry.id}:${platform}`).toMatch(
                    /^[a-f0-9]{64}$/,
                );
                expect(asset.size, `${entry.id}:${platform}`).toBeGreaterThan(
                    0,
                );
                expect(asset.url, `${entry.id}:${platform}`).toMatch(
                    /^https:\/\//,
                );
            }
            for (const [platform, asset] of Object.entries(
                entry.pinnedGithubAssets ?? {},
            )) {
                if (!asset)
                    throw new Error(`${entry.id}:${platform} is missing`);
                expect(asset.sha256, `${entry.id}:${platform}`).toMatch(
                    /^[a-f0-9]{64}$/,
                );
                expect(asset.size, `${entry.id}:${platform}`).toBeGreaterThan(
                    0,
                );
            }
        }
    });

    it("uses Red Hat's native XML server instead of requiring Java", () => {
        const xml = getManagedLanguageToolCatalogEntry("xml");
        expect(xml?.assetNames["darwin-arm64"]).toBe(
            "lemminx-osx-aarch_64.zip",
        );
        expect(xml?.executableNames).toContain("lemminx");
    });

    it("pins Kotlin and shares Java's managed runtime", () => {
        const kotlin = getManagedLanguageToolCatalogEntry("kotlin");
        expect(kotlin?.pinnedGithubAsset?.tag).toBe("1.3.13");
        expect(kotlin?.pinnedGithubAsset?.sha256).toHaveLength(64);
        expect(kotlin?.dependencies).toEqual(["java"]);
    });

    it("keeps the private .NET SDK hidden behind the C# installation", () => {
        const csharp = getManagedLanguageToolCatalogEntry("csharp");
        const dotnet = getManagedLanguageToolCatalogEntry("dotnet-sdk");
        expect(csharp?.dependencies).toEqual(["dotnet-sdk"]);
        expect(dotnet?.hidden).toBe(true);
        expect(dotnet?.dotnetSdk?.version).toBe("8.0.423");
    });

    it.each([
        ["sql", "sql"],
        ["dart", "dart"],
        ["zig", "zig"],
        ["toml", "toml"],
        ["terraform", "terraform"],
        ["hcl", "terraform"],
        ["haskell", "haskell"],
        ["latex", "latex"],
        ["bibtex", "latex"],
        ["clojure", "clojure"],
        ["erlang", "erlang"],
        ["asm", "asm"],
        ["swift", "swift"],
        ["ruby", "ruby"],
        ["scala", "scala"],
        ["r", "r"],
        ["powershell", "powershell"],
        ["makefile", "makefile"],
    ] as const)(
        "recommends %s through the %s managed tool",
        (language, toolId) => {
            expect(getManagedLanguageToolForLanguage(language)?.id).toBe(
                toolId,
            );
        },
    );

    it("does not offer the amd64-only SQLS archive on ARM", () => {
        const sql = getManagedLanguageToolCatalogEntry("sql");
        // SQLS moved from its original personal repository into the sqls-server
        // organization. GitHub redirects the release API request, but the returned
        // asset URL uses the new owner. Keeping the canonical owner pinned here is
        // essential because Axon intentionally rejects release downloads whose
        // repository path differs from the reviewed catalog source.
        expect(sql?.repository).toBe("sqls-server/sqls");
        expect(sql?.assetNames["darwin-arm64"]).toBeUndefined();
        expect(sql?.assetNames["linux-arm64"]).toBeUndefined();
    });

    it("installs PowerShell Editor Services with a managed pwsh runtime", () => {
        const powershell = getManagedLanguageToolCatalogEntry("powershell");
        const runtime =
            getManagedLanguageToolCatalogEntry("powershell-runtime");
        expect(powershell?.dependencies).toEqual(["powershell-runtime"]);
        expect(powershell?.launcher?.kind).toBe("powershell-editor-services");
        expect(runtime?.hidden).toBe(true);
        expect(
            runtime?.pinnedGithubAssets?.["darwin-arm64"]?.sha256,
        ).toHaveLength(64);
    });

    it("pins the Makefile server dependency API and repair revision", () => {
        const makefile = getManagedLanguageToolCatalogEntry("makefile");
        const installer = makefile?.ecosystemInstaller;
        expect(installer?.kind).toBe("python-venv");
        if (installer?.kind !== "python-venv") {
            throw new Error("Makefile must use the Python installer");
        }

        expect(installer.additionalPackages).toContain(
            "lsp-tree-sitter==0.1.1",
        );
        expect(installer.validationModules).toContain(
            "make_language_server.server",
        );
        expect(installer.installVersion).toBe("0.0.23+axon.1");
    });

    it("uses the verified Metals bootstrap with Axon's managed Java", () => {
        const scala = getManagedLanguageToolCatalogEntry("scala");
        expect(scala?.openVsx?.platforms).toContain("universal");
        expect(scala?.dependencies).toEqual(["java"]);
        expect(scala?.launcher?.artifact).toBe(
            "org.scalameta:metals_2.13:1.6.7",
        );
    });
});
