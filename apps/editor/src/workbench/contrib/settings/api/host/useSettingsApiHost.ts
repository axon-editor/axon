/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect, useRef } from "react";
import type { AxonSettings } from "@axon/settings-api";
import {
    DEFAULT_SETTINGS,
    normalizeSettings,
} from "@axon-editor/shared/core/settings";
import type { SettingsApiHostRequest, SettingsApiHostResult } from "@axon-editor/shared/core/extensionApi/settingsApi";
import {
    applySettingsPatch,
    collectResetKeys,
    diffSettingsKeys,
    findUnknownPatchKey,
    readSettingsPath,
    resolveSettingsRoot,
    setSettingsPath,
    type SettingsWorkspaceRoot,
} from "../model/settingsApiModel";

interface UseSettingsApiHostOptions {
    folderPath: string | null;
    handleOpenSettingsTab: () => void;
    handleSettingsPreview: (settings: AxonSettings) => void;
    workspaceRoots: SettingsWorkspaceRoot[];
    workspaceTrusted: boolean;
}

interface PreviewState {
    rootPath: string | null;
    settings: AxonSettings;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatSettingsError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

export const useSettingsApiHost = ({
    folderPath,
    handleOpenSettingsTab,
    handleSettingsPreview,
    workspaceRoots,
    workspaceTrusted,
}: UseSettingsApiHostOptions) => {
    const lastKnownSettingsRef = useRef<AxonSettings | null>(null);
    const previewStateRef = useRef<PreviewState | null>(null);

    const handleRequest = useCallback(
        async (request: SettingsApiHostRequest) => {
            const respond = (result: SettingsApiHostResult) => {
                // Main keeps the extension promise pending until this
                // acknowledgement lands, so every branch must report explicitly.
                window.axon.reportSettingsApiResult(request.requestId, result);
            };
            const fail = (message: string) => respond({ ok: false, message });

            const resolveRoot = (rawRootPath?: string | null) => {
                const resolved = resolveSettingsRoot(
                    rawRootPath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolved.ok) {
                    fail(resolved.message);
                    return null;
                }
                return resolved;
            };

            const requireWritable = () => {
                if (folderPath && !workspaceTrusted) {
                    fail(
                        "Settings updates are disabled until this workspace is trusted.",
                    );
                    return false;
                }
                return true;
            };

            const reportSavedChange = (
                rootPath: string | null,
                previous: AxonSettings,
                saved: AxonSettings,
            ) => {
                lastKnownSettingsRef.current = saved;
                previewStateRef.current = null;
                // The sender window is excluded from main's settings:changed
                // broadcast, so apply the saved settings locally and report the
                // extension event for this renderer explicitly.
                handleSettingsPreview(saved);
                const changedKeys = diffSettingsKeys(previous, saved);
                if (changedKeys.length === 0) return;
                window.axon.reportSettingsApiEvent({
                    event: "settings-changed",
                    payload: { rootPath, settings: saved, changedKeys },
                });
            };

            const saveSettings = async (
                rootPath: string | null,
                previous: AxonSettings,
                next: AxonSettings,
            ) => {
                const saved = normalizeSettings(
                    await window.axon.updateSettings(next, rootPath),
                );
                reportSavedChange(rootPath, previous, saved);
                return saved;
            };

            if (request.operation === "get") {
                const root = resolveRoot(request.request.rootPath);
                if (!root) return;
                try {
                    const settings = normalizeSettings(
                        await window.axon.getSettings(root.path),
                    );
                    lastKnownSettingsRef.current = settings;
                    if (request.request.key !== undefined) {
                        const entry = readSettingsPath(
                            settings,
                            request.request.key,
                        );
                        if (!entry.found) {
                            fail(
                                `No setting matches "${request.request.key}".`,
                            );
                            return;
                        }
                        respond({
                            ok: true,
                            message: `Read setting ${request.request.key}.`,
                            value: entry.value,
                        });
                        return;
                    }
                    respond({
                        ok: true,
                        message: "Loaded settings.",
                        settings,
                    });
                } catch (error) {
                    fail(formatSettingsError(error, "Failed to load settings."));
                }
                return;
            }

            if (request.operation === "getDefaults") {
                const defaults = normalizeSettings(DEFAULT_SETTINGS);
                if (request.request.key !== undefined) {
                    const entry = readSettingsPath(
                        defaults,
                        request.request.key,
                    );
                    if (!entry.found) {
                        fail(
                            `No default setting matches "${request.request.key}".`,
                        );
                        return;
                    }
                    respond({
                        ok: true,
                        message: `Read default setting ${request.request.key}.`,
                        value: entry.value,
                    });
                    return;
                }
                respond({
                    ok: true,
                    message: "Loaded default settings.",
                    defaults,
                });
                return;
            }

            if (request.operation === "set") {
                if (!requireWritable()) return;
                const root = resolveRoot(request.request.rootPath);
                if (!root) return;
                try {
                    const current = normalizeSettings(
                        await window.axon.getSettings(root.path),
                    );
                    const entry = readSettingsPath(current, request.request.key);
                    if (!entry.found) {
                        fail(
                            `No setting matches "${request.request.key}".`,
                        );
                        return;
                    }
                    const next = setSettingsPath(
                        current,
                        request.request.key,
                        request.request.value,
                    );
                    const saved = await saveSettings(root.path, current, next);
                    respond({
                        ok: true,
                        message: `Updated setting ${request.request.key}.`,
                        settings: saved,
                    });
                } catch (error) {
                    fail(
                        formatSettingsError(error, "Failed to update setting."),
                    );
                }
                return;
            }

            if (request.operation === "update") {
                if (!requireWritable()) return;
                const root = resolveRoot(request.request.rootPath);
                if (!root) return;
                try {
                    const current = normalizeSettings(
                        await window.axon.getSettings(root.path),
                    );
                    const unknownKey = findUnknownPatchKey(
                        current,
                        request.request.patch,
                    );
                    if (unknownKey) {
                        fail(`No setting matches "${unknownKey}".`);
                        return;
                    }
                    const next = applySettingsPatch(
                        current,
                        request.request.patch,
                    );
                    const saved = await saveSettings(root.path, current, next);
                    respond({
                        ok: true,
                        message: "Updated settings.",
                        settings: saved,
                    });
                } catch (error) {
                    fail(
                        formatSettingsError(error, "Failed to update settings."),
                    );
                }
                return;
            }

            if (request.operation === "reset") {
                if (!requireWritable()) return;
                const root = resolveRoot(request.request.rootPath);
                if (!root) return;
                const keys = collectResetKeys(request.request);
                if (keys.length === 0) {
                    fail("A settings key is required.");
                    return;
                }
                try {
                    const current = normalizeSettings(
                        await window.axon.getSettings(root.path),
                    );
                    const defaults = normalizeSettings(DEFAULT_SETTINGS);
                    let next = current;
                    for (const key of keys) {
                        const defaultEntry = readSettingsPath(defaults, key);
                        if (!defaultEntry.found) {
                            fail(`No default setting matches "${key}".`);
                            return;
                        }
                        if (!readSettingsPath(current, key).found) {
                            fail(`No setting matches "${key}".`);
                            return;
                        }
                        next = setSettingsPath(next, key, defaultEntry.value);
                    }
                    const saved = await saveSettings(root.path, current, next);
                    respond({
                        ok: true,
                        message:
                            keys.length === 1
                                ? `Reset setting ${keys[0]}.`
                                : `Reset ${keys.length} settings.`,
                        settings: saved,
                    });
                } catch (error) {
                    fail(
                        formatSettingsError(error, "Failed to reset settings."),
                    );
                }
                return;
            }

            if (request.operation === "preview") {
                if (!requireWritable()) return;
                const root = resolveRoot(request.request.rootPath);
                if (!root) return;
                try {
                    const preview = previewStateRef.current;
                    const base =
                        preview && preview.rootPath === root.path
                            ? preview.settings
                            : normalizeSettings(
                                  await window.axon.getSettings(root.path),
                              );
                    const unknownKey = findUnknownPatchKey(
                        base,
                        request.request.patch,
                    );
                    if (unknownKey) {
                        fail(`No setting matches "${unknownKey}".`);
                        return;
                    }
                    const previewed = applySettingsPatch(
                        base,
                        request.request.patch,
                    );
                    previewStateRef.current = {
                        rootPath: root.path,
                        settings: previewed,
                    };
                    handleSettingsPreview(previewed);
                    await window.axon.previewSettings(previewed);
                    respond({
                        ok: true,
                        message: "Previewed settings.",
                        settings: previewed,
                    });
                } catch (error) {
                    fail(
                        formatSettingsError(
                            error,
                            "Failed to preview settings.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "clearPreview") {
                const preview = previewStateRef.current;
                const root = resolveRoot(
                    preview ? preview.rootPath : undefined,
                );
                if (!root) return;
                try {
                    const saved = normalizeSettings(
                        await window.axon.getSettings(root.path),
                    );
                    previewStateRef.current = null;
                    handleSettingsPreview(saved);
                    await window.axon.previewSettings(saved);
                    respond({
                        ok: true,
                        message: "Cleared settings preview.",
                        settings: saved,
                    });
                } catch (error) {
                    fail(
                        formatSettingsError(
                            error,
                            "Failed to clear settings preview.",
                        ),
                    );
                }
                return;
            }

            handleOpenSettingsTab();
            respond({ ok: true, message: "Opened Settings." });
        },
        [
            folderPath,
            handleOpenSettingsTab,
            handleSettingsPreview,
            workspaceRoots,
            workspaceTrusted,
        ],
    );

    useEffect(() => {
        const cleanup = window.axon.onSettingsApiRequest((request) => {
            // Keep the IPC listener synchronous while disk reads, writes, and
            // preview broadcasts report their acknowledgement later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);

    useEffect(() => {
        let active = true;
        void window.axon
            .getSettings(folderPath)
            .then((settings) => {
                if (!active) return;
                lastKnownSettingsRef.current = normalizeSettings(settings);
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, [folderPath]);

    useEffect(() => {
        const cleanup = window.axon.onSettingsChanged((nextSettings) => {
            const next = normalizeSettings(nextSettings);
            const previous =
                lastKnownSettingsRef.current ?? DEFAULT_SETTINGS;
            lastKnownSettingsRef.current = next;
            const changedKeys = diffSettingsKeys(previous, next);
            if (changedKeys.length === 0) return;
            window.axon.reportSettingsApiEvent({
                event: "settings-changed",
                payload: {
                    rootPath: folderPath,
                    settings: next,
                    changedKeys,
                },
            });
        });
        return cleanup;
    }, [folderPath]);
};
