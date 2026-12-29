/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    DebugActionResult,
    DebugClientEvent,
    DebugDisposable,
    DebugRequestResult,
    DebugSessionResult,
    DebuggerAdapterStatus,
} from "@axon/debug-api";
import type {
    DebugApiHostPayload,
    DebugApiHostRequest,
    DebugApiHostResult,
} from "../../../../shared/debug/extensionApi/debugApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    normalizeDebugClientEvent,
    normalizeDebugHostResult,
    normalizeDebugRequest,
    normalizeDebugStartRequest,
    normalizeDebugStopRequest,
} from "../model/debugApiNormalizers";

const DEBUG_REQUEST_TIMEOUT_MS = 10_000;

interface DebugEventListener {
    rendererId: number | null;
    listener: (event: DebugClientEvent) => void;
}

export interface DebugHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: DebugApiHostRequest,
    ) => boolean;
}

export interface DebugHost {
    listAdapters(rendererId: number | null): Promise<DebuggerAdapterStatus[]>;
    start(rendererId: number | null, request: unknown): Promise<DebugSessionResult>;
    request(rendererId: number | null, request: unknown): Promise<DebugRequestResult>;
    stop(rendererId: number | null, request: unknown): Promise<DebugActionResult>;
    onEvent(
        extensionId: string,
        rendererId: number | null,
        listener: (event: DebugClientEvent) => void,
    ): DebugDisposable;
    openDebugger(rendererId: number | null): Promise<DebugActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

export const createDebugHost = (deps: DebugHostDependencies): DebugHost => {
    const eventListeners = new Map<string, Set<DebugEventListener>>();
    const bridge = createRendererRequestHost<
        DebugApiHostPayload,
        DebugApiHostResult
    >({
        timeoutMs: DEBUG_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The debug host did not respond in time.",
        unavailableMessage: "No renderer window is available for debugging.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeDebugHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload carries the operation and validated debug request. The
            // bridge only adds the correlation id echoed by the renderer.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            } as DebugApiHostRequest);
        },
    });

    const request = (
        rendererId: number | null,
        payload: DebugApiHostPayload,
    ) => bridge.request(rendererId, payload);

    const listAdapters = async (
        rendererId: number | null,
    ): Promise<DebuggerAdapterStatus[]> => {
        const result = await request(rendererId, {
            operation: "listAdapters",
        });
        return result.adapters ?? [];
    };

    const start = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<DebugSessionResult> => {
        const normalized = normalizeDebugStartRequest(rawRequest);
        if (!normalized.ok) {
            return {
                ok: false,
                message: normalized.message,
                snapshot: null,
            };
        }
        const result = await request(rendererId, {
            operation: "start",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            snapshot: result.snapshot ?? null,
        };
    };

    const sendRequest = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<DebugRequestResult> => {
        const normalized = normalizeDebugRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await request(rendererId, {
            operation: "request",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            ...(result.body === undefined ? {} : { body: result.body }),
        };
    };

    const stop = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<DebugActionResult> => {
        const normalized = normalizeDebugStopRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await request(rendererId, {
            operation: "stop",
            request: normalized.request,
        });
        return { ok: result.ok, message: result.message };
    };

    const openDebugger = async (
        rendererId: number | null,
    ): Promise<DebugActionResult> => {
        const result = await request(rendererId, {
            operation: "openDebugger",
        });
        return { ok: result.ok, message: result.message };
    };

    const onEvent = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: DebugClientEvent) => void,
    ): DebugDisposable => {
        if (typeof listener !== "function") {
            throw new Error("Debug event listener must be a function.");
        }
        let extensionListeners = eventListeners.get(extensionId);
        if (!extensionListeners) {
            extensionListeners = new Set();
            eventListeners.set(extensionId, extensionListeners);
        }
        const record: DebugEventListener = { rendererId, listener };
        extensionListeners.add(record);
        return {
            dispose: () => {
                const current = eventListeners.get(extensionId);
                if (!current) return;
                current.delete(record);
                if (current.size === 0) eventListeners.delete(extensionId);
            },
        };
    };

    const handleEvent = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw) || raw.event !== "debug-event") return;
        const event = normalizeDebugClientEvent(raw.payload);
        if (!event) return;
        for (const extensionListeners of eventListeners.values()) {
            for (const record of [...extensionListeners]) {
                // Listeners registered during a renderer-scoped activation only
                // observe that window's debug stream. Null renderer ids fall back
                // to all windows instead of becoming permanently silent.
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

    return {
        listAdapters,
        start,
        request: sendRequest,
        stop,
        onEvent,
        openDebugger,
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
        handleEvent,
        releaseExtension: (extensionId) => {
            eventListeners.delete(extensionId);
        },
    };
};

let configuredDebugHost: DebugHost | null = null;

export const configureDebugHost = (host: DebugHost | null) => {
    configuredDebugHost = host;
};

export const getDebugHost = () => configuredDebugHost;
