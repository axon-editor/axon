/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    AxonSettings,
    SettingsActionResult,
    SettingsDefaultsResult,
    SettingsDisposable,
    SettingsGetResult,
    SettingsUpdateResult,
} from "@axon/settings-api";
import type {
    SettingsApiHostPayload,
    SettingsApiHostRequest,
    SettingsApiHostResult,
} from "../../../../shared/core/extensionApi/settingsApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    normalizeGetDefaultsRequest,
    normalizeGetRequest,
    normalizePreviewRequest,
    normalizeResetRequest,
    normalizeSetRequest,
    normalizeSettingsChangedEvent,
    normalizeSettingsHostResult,
    normalizeUpdateRequest,
} from "../model/settingsApiNormalizers";

const SETTINGS_REQUEST_TIMEOUT_MS = 10_000;

interface SettingsChangeListener {
    rendererId: number | null;
    listener: (settings: AxonSettings, changedKeys: string[]) => void;
}

export interface SettingsHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: SettingsApiHostRequest,
    ) => boolean;
}

export interface SettingsHost {
    get(rendererId: number | null, request?: unknown): Promise<SettingsGetResult>;
    getDefaults(
        rendererId: number | null,
        request?: unknown,
    ): Promise<SettingsDefaultsResult>;
    set(
        rendererId: number | null,
        request: unknown,
    ): Promise<SettingsUpdateResult>;
    update(
        rendererId: number | null,
        request: unknown,
    ): Promise<SettingsUpdateResult>;
    reset(
        rendererId: number | null,
        request: unknown,
    ): Promise<SettingsUpdateResult>;
    preview(
        rendererId: number | null,
        request: unknown,
    ): Promise<SettingsUpdateResult>;
    clearPreview(rendererId: number | null): Promise<SettingsUpdateResult>;
    open(rendererId: number | null): Promise<SettingsActionResult>;
    onDidChange(
        extensionId: string,
        rendererId: number | null,
        listener: (settings: AxonSettings, changedKeys: string[]) => void,
    ): SettingsDisposable;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

export const createSettingsHost = (
    deps: SettingsHostDependencies,
): SettingsHost => {
    const listeners = new Map<string, Set<SettingsChangeListener>>();
    const bridge = createRendererRequestHost<
        SettingsApiHostPayload,
        SettingsApiHostResult
    >({
        timeoutMs: SETTINGS_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The settings host did not respond in time.",
        unavailableMessage: "No renderer window is available for settings.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeSettingsHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload carries the operation and validated settings request.
            // The bridge only injects the correlation id echoed by the renderer.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            } as SettingsApiHostRequest);
        },
    });

    const request = (rendererId: number | null, payload: SettingsApiHostPayload) =>
        bridge.request(rendererId, payload);

    const get = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<SettingsGetResult> => {
        const normalized = normalizeGetRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await request(rendererId, {
            operation: "get",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            settings: result.settings,
            ...(result.value === undefined ? {} : { value: result.value }),
        };
    };

    const getDefaults = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<SettingsDefaultsResult> => {
        const normalized = normalizeGetDefaultsRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await request(rendererId, {
            operation: "getDefaults",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            defaults: result.defaults,
            ...(result.value === undefined ? {} : { value: result.value }),
        };
    };

    const updateResult = (result: SettingsApiHostResult): SettingsUpdateResult => {
        if (result.ok && !result.settings) {
            return {
                ok: false,
                message: "The settings host returned no settings.",
            };
        }
        return {
            ok: result.ok,
            message: result.message,
            settings: result.settings,
        };
    };

    const set = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<SettingsUpdateResult> => {
        const normalized = normalizeSetRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await request(rendererId, {
            operation: "set",
            request: normalized.request,
        });
        return updateResult(result);
    };

    const update = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<SettingsUpdateResult> => {
        const normalized = normalizeUpdateRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await request(rendererId, {
            operation: "update",
            request: normalized.request,
        });
        return updateResult(result);
    };

    const reset = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<SettingsUpdateResult> => {
        const normalized = normalizeResetRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await request(rendererId, {
            operation: "reset",
            request: normalized.request,
        });
        return updateResult(result);
    };

    const preview = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<SettingsUpdateResult> => {
        const normalized = normalizePreviewRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const result = await request(rendererId, {
            operation: "preview",
            request: normalized.request,
        });
        return updateResult(result);
    };

    const clearPreview = async (
        rendererId: number | null,
    ): Promise<SettingsUpdateResult> => {
        const result = await request(rendererId, {
            operation: "clearPreview",
        });
        return updateResult(result);
    };

    const open = async (
        rendererId: number | null,
    ): Promise<SettingsActionResult> => {
        const result = await request(rendererId, { operation: "open" });
        return { ok: result.ok, message: result.message };
    };

    const onDidChange = (
        extensionId: string,
        rendererId: number | null,
        listener: (settings: AxonSettings, changedKeys: string[]) => void,
    ): SettingsDisposable => {
        if (typeof listener !== "function") {
            throw new Error("Settings change listener must be a function.");
        }
        let extensionListeners = listeners.get(extensionId);
        if (!extensionListeners) {
            extensionListeners = new Set();
            listeners.set(extensionId, extensionListeners);
        }
        const record: SettingsChangeListener = { rendererId, listener };
        extensionListeners.add(record);
        return {
            dispose: () => {
                const current = listeners.get(extensionId);
                if (!current) return;
                current.delete(record);
                if (current.size === 0) listeners.delete(extensionId);
            },
        };
    };

    const handleEvent = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw) || raw.event !== "settings-changed") return;
        const event = normalizeSettingsChangedEvent(raw.payload);
        if (!event) return;
        for (const extensionListeners of listeners.values()) {
            for (const record of [...extensionListeners]) {
                // Listeners registered during a renderer-scoped activation only
                // observe that window's settings events. Null renderer ids fall
                // back to all windows instead of becoming permanently silent.
                if (
                    record.rendererId !== null &&
                    record.rendererId !== rendererId
                ) {
                    continue;
                }
                record.listener(event.settings, event.changedKeys);
            }
        }
    };

    return {
        get,
        getDefaults,
        set,
        update,
        reset,
        preview,
        clearPreview,
        open,
        onDidChange,
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
        handleEvent,
        releaseExtension: (extensionId) => {
            listeners.delete(extensionId);
        },
    };
};

let configuredSettingsHost: SettingsHost | null = null;

export const configureSettingsHost = (host: SettingsHost | null) => {
    configuredSettingsHost = host;
};

export const getSettingsHost = () => configuredSettingsHost;
