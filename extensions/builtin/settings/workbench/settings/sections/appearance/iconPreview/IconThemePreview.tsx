/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type ResolvedExtensionIconTheme } from "@axon-editor/shared/extensions/extensions";
import { createIconThemeResolver } from "@axon-editor/renderer/shared/lib/iconTheme/resolver/iconThemeResolver";

interface PreviewSample {
    label: string;
    iconPath: string;
}

interface LoadedPreviewAssets {
    theme: ResolvedExtensionIconTheme;
    urls: Record<string, string>;
}

const PREVIEW_FILE_NAMES = [
    "main.ts",
    "package.json",
    "README.md",
    "index.css",
] as const;
const PREVIEW_FOLDERS = [
    { name: "src", expanded: false },
    { name: "docs", expanded: true },
] as const;

/**
 * Shows a compact inline sample of the selected icon theme so the Appearance
 * picker communicates more than the extension label. The resolver runs with
 * identity asset URLs to discover only the files needed for these six samples,
 * then requests tickets once per selected theme instead of minting every icon
 * in a large pack just to draw this row.
 */
const IconThemePreview = ({
    iconTheme,
}: {
    iconTheme: ResolvedExtensionIconTheme | null;
}) => {
    const resolver = useMemo(() => {
        if (!iconTheme) return null;
        const identityUrls = Object.fromEntries(
            Object.values(iconTheme.iconDefinitions).map((assetPath) => [
                assetPath,
                assetPath,
            ]),
        );
        return createIconThemeResolver(iconTheme, identityUrls);
    }, [iconTheme]);

    const samples = useMemo<PreviewSample[]>(() => {
        if (!resolver) return [];
        const entries: Array<[string, string | null]> = [
            ...PREVIEW_FILE_NAMES.map(
                (filename) =>
                    [filename, resolver.resolveFile(filename)] as [
                        string,
                        string | null,
                    ],
            ),
            ...PREVIEW_FOLDERS.map(
                (folder) =>
                    [
                        folder.name,
                        resolver.resolveFolder(folder.name, folder.expanded),
                    ] as [string, string | null],
            ),
        ];
        return entries.flatMap(([label, iconPath]) =>
            iconPath ? [{ label, iconPath }] : [],
        );
    }, [resolver]);

    const [loadedAssets, setLoadedAssets] =
        useState<LoadedPreviewAssets | null>(null);

    useEffect(() => {
        if (!iconTheme) return;
        const paths = [...new Set(samples.map((sample) => sample.iconPath))];
        if (paths.length === 0) {
            setLoadedAssets({ theme: iconTheme, urls: {} });
            return;
        }

        let cancelled = false;
        if (typeof window.axon.getExtensionAssetUrls !== "function") {
            setLoadedAssets({ theme: iconTheme, urls: {} });
            return;
        }

        void window.axon
            .getExtensionAssetUrls(iconTheme.extensionId, paths)
            .then((result) => {
                if (cancelled) return;
                setLoadedAssets({
                    theme: iconTheme,
                    urls: result.ok ? result.urls : {},
                });
            })
            .catch(() => {
                if (cancelled) return;
                setLoadedAssets({ theme: iconTheme, urls: {} });
            });

        return () => {
            cancelled = true;
        };
    }, [iconTheme, samples]);

    if (!iconTheme) return null;

    const loaded = loadedAssets?.theme === iconTheme ? loadedAssets : null;
    const visibleSamples = loaded
        ? samples.flatMap((sample) => {
              const url = loaded.urls[sample.iconPath];
              return url ? [{ ...sample, url }] : [];
          })
        : [];

    return (
        <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-[var(--axon-panel-border)] bg-[var(--axon-panel-background)] px-2.5 py-1.5 text-[11px] text-[var(--axon-editor-foreground)]">
            <span className="text-[10px] uppercase tracking-[0.08em] opacity-40">
                Preview
            </span>
            {!loaded ? (
                <LoaderCircle
                    size={13}
                    className="animate-spin opacity-50"
                    aria-label="Loading icon preview"
                />
            ) : visibleSamples.length > 0 ? (
                visibleSamples.map((sample) => (
                    <span
                        key={sample.label}
                        className="inline-flex min-w-0 items-center gap-1.5 opacity-85"
                    >
                        <img
                            src={sample.url}
                            alt=""
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0"
                        />
                        <span className="truncate">{sample.label}</span>
                    </span>
                ))
            ) : (
                <span className="opacity-45">No preview available</span>
            )}
        </div>
    );
};

export default IconThemePreview;
