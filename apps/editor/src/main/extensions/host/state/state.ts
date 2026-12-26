/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import fs from "fs";
import path from "path";
import {
    emptyExtensionContributions,
    getExtensionRepositoryUrl,
    type ExtensionInfo,
    type ExtensionManifest,
    type ExtensionState,
} from "@axon/extension-api";
import {
    EXTENSION_MANIFEST_FILE,
    getBundledExtensionsPath,
    getUserExtensionsPath,
    getWorkspaceExtensionsPath,
    resolveExtensionPath,
} from "../../paths";
import { readExtensionTheme } from "../../themeNormalizer";
import { readExtensionIconTheme } from "../../iconTheme/normalize";
import {
    AVAILABLE_EXTENSION_ACTIVATION_EVENTS,
    getExtensionActivationReason,
    getExtensionHostKind,
    getExtensionLifecycle,
} from "../runtime/activation/activation";
import {
    activateStartupExtensions,
    applyActivationState,
    getExtensionActivationRecords,
} from "../runtime/activation/activationStore";
import { createExtensionContributionRegistry } from "../runtime/contributions/contributionRegistry";
import { findExtensionDirectories } from "../shared/discovery";
import { readDisabledExtensionIds } from "./enablement";
import { readJsonFile } from "../shared/json";
import {
    inferExtensionKind,
    normalizeExtensionContributions,
    normalizeExtensionManifest,
} from "../shared/manifest";
import {
    createExtensionRuntimeRegistrations,
    summarizeExtensionRuntime,
} from "../runtime/host/runtime";
import { getRuntimeDiagnostics } from "../runtime/host/runtimeHost";
import {
    markExtensionHostTiming,
    startExtensionHostTiming,
} from "../runtime/diagnostics/diagnostics";

type ExtensionDiscoveryCacheEntry = {
    disabledKey: string;
    rootPath: string | null;
    extensions: ExtensionInfo[];
};

const extensionDiscoveryCache = new Map<string, ExtensionDiscoveryCacheEntry>();

function getDisabledCacheKey(disabledIds: Set<string>) {
    return Array.from(disabledIds).sort().join("\n");
}

function getDiscoveryCacheKey(
    source: ExtensionInfo["source"],
    rootPath: string | null,
) {
    return `${source}:${rootPath ?? "none"}`;
}

function readExtensionsForSource(
    rootPath: string | null,
    source: ExtensionInfo["source"],
    disabledIds: Set<string>,
): Promise<ExtensionInfo[]> {
    const disabledKey = getDisabledCacheKey(disabledIds);
    const cacheKey = getDiscoveryCacheKey(source, rootPath);
    const cached = extensionDiscoveryCache.get(cacheKey);
    if (cached?.rootPath === rootPath && cached.disabledKey === disabledKey) {
        return Promise.resolve(cached.extensions);
    }

    // Manifest and theme reads are async, so the cache stores a resolved promise
    // rather than blocking callers on disk. Concurrent refreshes for the same key
    // share one discovery pass instead of reading every package twice.
    const pending = (async () => {
        const extensions = (
            await Promise.all(
                findExtensionDirectories(rootPath).map((extensionPath) =>
                    loadExtensionFromPath(extensionPath, source, disabledIds),
                ),
            )
        ).filter((extension): extension is ExtensionInfo => extension !== null);

        extensionDiscoveryCache.set(cacheKey, {
            disabledKey,
            rootPath,
            extensions,
        });

        return extensions;
    })();

    return pending;
}

export function invalidateExtensionStateCache(
    source?: ExtensionInfo["source"],
) {
    if (!source) {
        extensionDiscoveryCache.clear();
        return;
    }

    for (const cacheKey of Array.from(extensionDiscoveryCache.keys())) {
        if (cacheKey.startsWith(`${source}:`)) {
            extensionDiscoveryCache.delete(cacheKey);
        }
    }
}

function finalizeExtensionState(input: {
    extensions: ExtensionInfo[];
    userExtensionsPath: string;
    workspaceExtensionsPath: string | null;
    folderPath?: string | null;
    startedAt: ReturnType<typeof startExtensionHostTiming>;
}) {
    const activatedExtensions = input.extensions.map((extension) => {
        const activatedExtension = applyActivationState(extension);
        const runtimeDiagnostics = getRuntimeDiagnostics(activatedExtension);
        const runtimeErrors = runtimeDiagnostics.errors.filter(
            (error) => !activatedExtension.errors.includes(error),
        );

        if (runtimeErrors.length === 0 && !runtimeDiagnostics.activatedAt) {
            return activatedExtension;
        }

        return {
            ...activatedExtension,
            errors: [...activatedExtension.errors, ...runtimeErrors],
            lastActivatedAt:
                runtimeDiagnostics.activatedAt ??
                activatedExtension.lastActivatedAt,
            lifecycle:
                runtimeErrors.length > 0
                    ? "failed"
                    : activatedExtension.lifecycle,
        } satisfies ExtensionInfo;
    });
    const runtime = summarizeExtensionRuntime(activatedExtensions);
    const runtimeRegistrations =
        createExtensionRuntimeRegistrations(activatedExtensions);
    const contributionRegistry =
        createExtensionContributionRegistry(activatedExtensions);
    const activationRecords = getExtensionActivationRecords();
    markExtensionHostTiming("state", input.startedAt, {
        count: activatedExtensions.length,
        folderPath: input.folderPath,
    });

    return {
        extensions: activatedExtensions,
        contributionRegistry,
        activationRecords,
        runtimeRegistrations,
        userExtensionsPath: input.userExtensionsPath,
        workspaceExtensionsPath: input.workspaceExtensionsPath,
        hostStatus: {
            mode: runtime.mode,
            safeMode: true,
            message: runtime.message,
        },
        availableActivationEvents: AVAILABLE_EXTENSION_ACTIVATION_EVENTS,
    } satisfies ExtensionState;
}

async function readThemes(
    extensionPath: string,
    manifest: ExtensionManifest,
    contributes: ReturnType<typeof normalizeExtensionContributions>,
    enabled: boolean,
    errors: string[],
) {
    if (!enabled) return [];

    // Theme JSON is read asynchronously so extension discovery does not block the
    // main process while loading every bundled and marketplace theme during
    // startup. Malformed themes are recorded per-extension below, matching the
    // behavior of a synchronous parse while keeping the event loop free.
    const themeResults = await Promise.all(
        contributes.themes.map(async (theme) => {
            try {
                return await readExtensionTheme(
                    manifest.id,
                    manifest.name,
                    theme.id,
                    theme.label,
                    resolveExtensionPath(extensionPath, theme.path),
                );
            } catch (err) {
                errors.push(
                    `${theme.label}: ${err instanceof Error ? err.message : "failed to load theme"}`,
                );
                return [];
            }
        }),
    );
    return themeResults.flat();
}

// Icon theme JSON is also read asynchronously during extension discovery. A
// malformed pack is recorded on its extension instead of aborting discovery for
// every other theme, which keeps one broken download from hiding the picker.
const readIconThemes = async (
    extensionPath: string,
    manifest: ExtensionManifest,
    contributes: ReturnType<typeof normalizeExtensionContributions>,
    enabled: boolean,
    errors: string[],
) => {
    if (!enabled) return [];
    // Older manifests used the `icons` contribution key, so both are loaded
    // through the same normalization path while the registry keeps reporting
    // its existing contribution counts.
    const contributions = [...contributes.iconThemes, ...contributes.icons];
    const iconThemeResults = await Promise.all(
        contributions.map(async (iconTheme) => {
            try {
                return await readExtensionIconTheme(
                    manifest.id,
                    manifest.name,
                    iconTheme,
                    resolveExtensionPath(extensionPath, iconTheme.path),
                    extensionPath,
                );
            } catch (err) {
                errors.push(
                    `${iconTheme.label ?? iconTheme.id ?? "Icon theme"}: ${
                        err instanceof Error
                            ? err.message
                            : "failed to load icon theme"
                    }`,
                );
                return null;
            }
        }),
    );
    return iconThemeResults.filter(
        (iconTheme): iconTheme is NonNullable<typeof iconTheme> =>
            iconTheme !== null,
    );
};

export async function loadExtensionFromPath(
    extensionPath: string,
    source: ExtensionInfo["source"],
    disabledIds: Set<string>,
): Promise<ExtensionInfo | null> {
    const errors: string[] = [];
    const manifestPath = path.join(extensionPath, EXTENSION_MANIFEST_FILE);
    const manifest = normalizeExtensionManifest(
        await readJsonFile<unknown>(manifestPath),
    );
    if (!manifest) return null;

    const contributes = normalizeExtensionContributions(manifest.contributes);
    const enabled = !disabledIds.has(manifest.id);
    const hostKind = getExtensionHostKind(manifest);
    const themes = await readThemes(
        extensionPath,
        manifest,
        contributes,
        enabled,
        errors,
    );
    const iconThemes = await readIconThemes(
        extensionPath,
        manifest,
        contributes,
        enabled,
        errors,
    );

    return {
        id: manifest.id,
        name: manifest.name,
        publisher: manifest.publisher,
        version: manifest.version,
        description: manifest.description ?? "",
        repositoryUrl: getExtensionRepositoryUrl(manifest.repository),
        homepageUrl: manifest.homepage ?? null,
        kind: inferExtensionKind(manifest, contributes),
        source,
        path: extensionPath,
        main: manifest.main ?? null,
        enabled,
        builtin: source === "internal",
        categories: manifest.categories ?? [],
        activationEvents: manifest.activationEvents ?? [],
        contributes,
        themes,
        iconThemes,
        errors,
        hasWebview: fs.existsSync(path.join(extensionPath, "webview")),
        active: enabled && errors.length === 0,
        activatedEvents: [],
        lastActivatedAt: null,
        activationReason: getExtensionActivationReason(manifest, enabled),
        hostKind,
        lifecycle: getExtensionLifecycle(enabled, errors, hostKind),
    };
}

function createInternalExtension(): ExtensionInfo {
    return {
        id: "axon.builtin",
        name: "Axon Built-ins",
        publisher: "Axon",
        version: "1.0.0",
        description:
            "Built-in themes, file icons, language metadata, snippets, and commands that ship with Axon.",
        repositoryUrl: null,
        homepageUrl: null,
        kind: "mixed",
        source: "internal",
        path: "app://axon/builtin",
        main: null,
        enabled: true,
        builtin: true,
        categories: ["Themes", "Icons", "Languages", "Snippets"],
        activationEvents: ["onStartup"],
        contributes: emptyExtensionContributions(),
        themes: [],
        iconThemes: [],
        errors: [],
        hasWebview: false,
        active: true,
        activatedEvents: [],
        lastActivatedAt: null,
        activationReason: "onStartup",
        hostKind: "declarative",
        lifecycle: "active",
    };
}

export async function getExtensionState(
    folderPath?: string | null,
): Promise<ExtensionState> {
    const stateStartedAt = startExtensionHostTiming();
    const bundledExtensionsPath = getBundledExtensionsPath();
    const userExtensionsPath = getUserExtensionsPath();
    const workspaceExtensionsPath = getWorkspaceExtensionsPath(folderPath);
    fs.mkdirSync(userExtensionsPath, { recursive: true });

    const disabledStartedAt = startExtensionHostTiming();
    const disabledIds = new Set(await readDisabledExtensionIds());
    markExtensionHostTiming("read-disabled", disabledStartedAt, {
        count: disabledIds.size,
    });

    const bundledStartedAt = startExtensionHostTiming();
    const bundledExtensions = await readExtensionsForSource(
        bundledExtensionsPath,
        "internal",
        disabledIds,
    );
    markExtensionHostTiming("discover-bundled", bundledStartedAt, {
        count: bundledExtensions.length,
        source: "internal",
    });

    const workspaceStartedAt = startExtensionHostTiming();
    const workspaceExtensions = await readExtensionsForSource(
        workspaceExtensionsPath,
        "workspace",
        disabledIds,
    );
    markExtensionHostTiming("discover-workspace", workspaceStartedAt, {
        count: workspaceExtensions.length,
        source: "workspace",
        folderPath,
    });

    const userStartedAt = startExtensionHostTiming();
    const userExtensions = await readExtensionsForSource(
        userExtensionsPath,
        "user",
        disabledIds,
    );
    markExtensionHostTiming("discover-user", userStartedAt, {
        count: userExtensions.length,
        source: "user",
    });

    const extensions = [
        createInternalExtension(),
        ...bundledExtensions,
        ...workspaceExtensions,
        ...userExtensions,
    ];
    activateStartupExtensions(extensions);
    return finalizeExtensionState({
        extensions,
        userExtensionsPath,
        workspaceExtensionsPath,
        folderPath,
        startedAt: stateStartedAt,
    });
}

export function refreshExtensionStateFromExistingState(
    state: ExtensionState,
    folderPath?: string | null,
) {
    return finalizeExtensionState({
        extensions: state.extensions,
        userExtensionsPath: state.userExtensionsPath,
        workspaceExtensionsPath: state.workspaceExtensionsPath,
        folderPath,
        startedAt: startExtensionHostTiming(),
    });
}
