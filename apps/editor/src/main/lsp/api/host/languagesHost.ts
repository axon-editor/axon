/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    LanguageDiagnosticsEvent,
    LanguageLogEvent,
    LanguageServerDiagnosticsRefreshResult,
    LanguageServerLifecycleResult,
    LanguageServerStatus,
    LanguageToolStatus,
    LanguagesActionResult,
    LanguagesDisposable,
} from "@axon/languages-api";
import type {
    LanguagesApiHostPayload,
    LanguagesApiHostRequest,
    LanguagesApiHostResult,
} from "../../../../shared/languages/extensionApi/languagesApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    normalizeLanguageDiagnosticsEvent,
    normalizeLanguageLogEvent,
    normalizeLanguagesHostResult,
    normalizeLanguagesRefreshRequest,
    normalizeLanguagesServersRequest,
    normalizeLanguagesStartRequest,
    normalizeLanguagesStopRequest,
} from "../model/languagesApiNormalizers";

const LANGUAGES_REQUEST_TIMEOUT_MS = 10_000;

interface LanguagesEventListener<Event> {
    rendererId: number | null;
    listener: (event: Event) => void;
}

export interface LanguagesHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: LanguagesApiHostRequest,
    ) => boolean;
}

export interface LanguagesHost {
    getServers(
        rendererId: number | null,
        request?: unknown,
    ): Promise<LanguageServerStatus[]>;
    start(
        rendererId: number | null,
        request?: unknown,
    ): Promise<LanguageServerLifecycleResult>;
    stop(
        rendererId: number | null,
        request?: unknown,
    ): Promise<LanguageServerLifecycleResult>;
    refreshDiagnostics(
        rendererId: number | null,
        request?: unknown,
    ): Promise<LanguageServerDiagnosticsRefreshResult>;
    listTools(rendererId: number | null): Promise<LanguageToolStatus[]>;
    onDiagnostics(
        extensionId: string,
        rendererId: number | null,
        listener: (event: LanguageDiagnosticsEvent) => void,
    ): LanguagesDisposable;
    onLog(
        extensionId: string,
        rendererId: number | null,
        listener: (event: LanguageLogEvent) => void,
    ): LanguagesDisposable;
    openLanguageTools(rendererId: number | null): Promise<LanguagesActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const addListener = <Event>(
    listeners: Map<string, Set<LanguagesEventListener<Event>>>,
    extensionId: string,
    rendererId: number | null,
    listener: (event: Event) => void,
): LanguagesDisposable => {
    if (typeof listener !== "function") {
        throw new Error("Languages event listener must be a function.");
    }
    let extensionListeners = listeners.get(extensionId);
    if (!extensionListeners) {
        extensionListeners = new Set();
        listeners.set(extensionId, extensionListeners);
    }
    const record: LanguagesEventListener<Event> = { rendererId, listener };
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

const notifyListeners = <Event>(
    listeners: Map<string, Set<LanguagesEventListener<Event>>>,
    rendererId: number,
    event: Event,
) => {
    for (const extensionListeners of listeners.values()) {
        for (const record of [...extensionListeners]) {
            // Listeners registered during a renderer-scoped activation only
            // observe that window's language stream. Null renderer ids fall
            // back to all windows instead of becoming permanently silent.
            if (
                record.rendererId !== null &&
                record.rendererId !== rendererId
            ) {
                continue;
            }
            record.listener(event);
        }
    }
};

export const createLanguagesHost = (
    deps: LanguagesHostDependencies,
): LanguagesHost => {
    const diagnosticsListeners = new Map<
        string,
        Set<LanguagesEventListener<LanguageDiagnosticsEvent>>
    >();
    const logListeners = new Map<
        string,
        Set<LanguagesEventListener<LanguageLogEvent>>
    >();
    const bridge = createRendererRequestHost<
        LanguagesApiHostPayload,
        LanguagesApiHostResult
    >({
        timeoutMs: LANGUAGES_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The languages host did not respond in time.",
        unavailableMessage: "No renderer window is available for languages.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeLanguagesHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload carries the operation and validated language request.
            // The bridge only adds the correlation id echoed by the renderer.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            } as LanguagesApiHostRequest);
        },
    });

    const request = (
        rendererId: number | null,
        payload: LanguagesApiHostPayload,
    ) => bridge.request(rendererId, payload);

    const getServers = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<LanguageServerStatus[]> => {
        const normalized = normalizeLanguagesServersRequest(rawRequest);
        if (!normalized.ok) return [];
        const result = await request(rendererId, {
            operation: "getServers",
            request: normalized.request,
        });
        return result.servers ?? [];
    };

    const start = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<LanguageServerLifecycleResult> => {
        const normalized = normalizeLanguagesStartRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message, servers: [] };
        }
        const result = await request(rendererId, {
            operation: "start",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            servers: result.servers ?? [],
        };
    };

    const stop = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<LanguageServerLifecycleResult> => {
        const normalized = normalizeLanguagesStopRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message, servers: [] };
        }
        const result = await request(rendererId, {
            operation: "stop",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            servers: result.servers ?? [],
        };
    };

    const refreshDiagnostics = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<LanguageServerDiagnosticsRefreshResult> => {
        const normalized = normalizeLanguagesRefreshRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message, serverIds: [] };
        }
        const result = await request(rendererId, {
            operation: "refreshDiagnostics",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            serverIds: result.serverIds ?? [],
        };
    };

    const listTools = async (
        rendererId: number | null,
    ): Promise<LanguageToolStatus[]> => {
        const result = await request(rendererId, { operation: "listTools" });
        return result.tools ?? [];
    };

    const openLanguageTools = async (
        rendererId: number | null,
    ): Promise<LanguagesActionResult> => {
        const result = await request(rendererId, {
            operation: "openLanguageTools",
        });
        return { ok: result.ok, message: result.message };
    };

    const onDiagnostics = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: LanguageDiagnosticsEvent) => void,
    ) => addListener(diagnosticsListeners, extensionId, rendererId, listener);

    const onLog = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: LanguageLogEvent) => void,
    ) => addListener(logListeners, extensionId, rendererId, listener);

    const handleEvent = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw)) return;
        if (raw.event === "diagnostics") {
            const event = normalizeLanguageDiagnosticsEvent(raw.payload);
            if (event) notifyListeners(diagnosticsListeners, rendererId, event);
            return;
        }
        if (raw.event === "log") {
            const event = normalizeLanguageLogEvent(raw.payload);
            if (event) notifyListeners(logListeners, rendererId, event);
        }
    };

    return {
        getServers,
        start,
        stop,
        refreshDiagnostics,
        listTools,
        onDiagnostics,
        onLog,
        openLanguageTools,
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
        handleEvent,
        releaseExtension: (extensionId) => {
            diagnosticsListeners.delete(extensionId);
            logListeners.delete(extensionId);
        },
    };
};

let configuredLanguagesHost: LanguagesHost | null = null;

export const configureLanguagesHost = (host: LanguagesHost | null) => {
    configuredLanguagesHost = host;
};

export const getLanguagesHost = () => configuredLanguagesHost;
