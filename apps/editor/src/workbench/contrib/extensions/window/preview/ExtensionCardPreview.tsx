/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import { Palette, Shapes } from "lucide-react";
import type { ExtensionListModel } from "../../lib/listingModels";
import { type ResolvedExtensionIconTheme } from "../../../../../shared/extensions/extensions";
import { createIconThemeResolver } from "@axon-editor/renderer/shared/lib/iconTheme/resolver/iconThemeResolver";

interface PreviewIconSample {
    label: string;
    iconPath: string;
}

interface LoadedIconAssets {
    theme: ResolvedExtensionIconTheme;
    urls: Record<string, string>;
}

interface Props {
    item: ExtensionListModel;
    variant?: "card" | "hero";
}

const ICON_SAMPLE_SPECS = [
    { kind: "file", name: "main.ts" },
    { kind: "file", name: "README.md" },
    { kind: "file", name: "package.json" },
    { kind: "folder", name: "src", expanded: false },
    { kind: "folder", name: "docs", expanded: true },
] as const;

/**
 * Renders a compact visual preview at the top of theme and icon-theme cards.
 * Installed packages already carry resolved tokens and icon definitions, so
 * the preview is accurate without reading extension files from the renderer.
 * Download cards have no resolved package data yet and show a neutral kind
 * hint instead of inventing colors that do not match the package after install.
 */
export const ExtensionCardPreview = ({ item, variant = "card" }: Props) => {
    const isHero = variant === "hero";
    const colorPreviews = item.themePreviews.filter(
        (preview) => preview.colors.length >= 2,
    );
    const iconTheme = item.iconThemePreviews[0] ?? null;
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
    const samples = useMemo<PreviewIconSample[]>(() => {
        if (!resolver) return [];
        return ICON_SAMPLE_SPECS.flatMap((spec) => {
            const iconPath =
                spec.kind === "file"
                    ? resolver.resolveFile(spec.name)
                    : resolver.resolveFolder(spec.name, spec.expanded);
            return iconPath ? [{ label: spec.name, iconPath }] : [];
        });
    }, [resolver]);
    const sampleKey = samples.map((sample) => sample.iconPath).join("|");
    const [loadedAssets, setLoadedAssets] = useState<LoadedIconAssets | null>(
        null,
    );

    useEffect(() => {
        if (!iconTheme || samples.length === 0) return;
        if (typeof window.axon.getExtensionAssetUrls !== "function") return;
        let cancelled = false;
        const paths = [...new Set(samples.map((sample) => sample.iconPath))];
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
    }, [iconTheme, sampleKey, samples]);

    if (colorPreviews.length > 0) {
        const previews = colorPreviews.slice(0, isHero ? 2 : 1);
        return (
            <div
                className={
                    isHero
                        ? "flex w-full shrink-0 flex-col gap-2 md:w-64"
                        : "space-y-1.5"
                }
            >
                {previews.map((preview) => (
                    <div
                        key={preview.id}
                        title={preview.label}
                        className="overflow-hidden rounded-xl border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)]"
                    >
                        <div className={isHero ? "flex h-20" : "flex h-9"}>
                            {preview.colors.map((color, index) => (
                                <span
                                    key={`${preview.id}-${color}-${index}`}
                                    className="flex-1"
                                    style={{ backgroundColor: color }}
                                />
                            ))}
                        </div>
                        {isHero && (
                            <div className="truncate px-2.5 py-1.5 text-[10px] text-[var(--axon-editor-foreground)] opacity-50">
                                {preview.label}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        );
    }

    if (iconTheme) {
        const loaded = loadedAssets?.theme === iconTheme ? loadedAssets : null;
        const visibleSamples = loaded
            ? samples.flatMap((sample) => {
                  const url = loaded.urls[sample.iconPath];
                  return url ? [{ ...sample, url }] : [];
              })
            : [];
        return (
            <div
                className={
                    isHero
                        ? "flex w-full shrink-0 flex-col justify-center rounded-xl border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] px-3 py-4 md:w-64"
                        : "flex min-h-10 items-center rounded-xl border border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] px-3 py-2"
                }
            >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    {visibleSamples.length > 0 ? (
                        visibleSamples.map((sample) => (
                            <span
                                key={sample.label}
                                title={sample.label}
                                className="inline-flex items-center gap-1.5 text-[10px] text-[var(--axon-editor-foreground)] opacity-75"
                            >
                                <img
                                    src={sample.url}
                                    alt=""
                                    aria-hidden="true"
                                    className="h-4 w-4 shrink-0"
                                />
                                {isHero && <span>{sample.label}</span>}
                            </span>
                        ))
                    ) : (
                        <span className="text-[10px] text-[var(--axon-editor-foreground)] opacity-40">
                            Loading icon preview...
                        </span>
                    )}
                </div>
            </div>
        );
    }

    if (item.kind !== "theme" && item.kind !== "icon-theme") return null;

    const isTheme = item.kind === "theme";
    const Icon = isTheme ? Palette : Shapes;
    return (
        <div
            className={
                isHero
                    ? "flex min-h-20 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] text-[11px] text-[var(--axon-editor-foreground)] opacity-50 md:w-64"
                    : "flex h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--axon-panel-border)] bg-[var(--axon-editor-background)] text-[10px] text-[var(--axon-editor-foreground)] opacity-45"
            }
        >
            <Icon size={13} className="text-[var(--axon-accent)]" />
            {isTheme
                ? "Palette preview after install"
                : "Icon preview after install"}
        </div>
    );
};
