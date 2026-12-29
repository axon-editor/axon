/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    TestDiscoveryResult,
    TestFinishedEvent,
    TestOutputEvent,
    TestRunResult,
    TestStopResult,
    TestingActionResult,
    TestingDisposable,
} from "@axon/testing-api";
import type {
    TestingApiHostPayload,
    TestingApiHostRequest,
    TestingApiHostResult,
} from "../../../../shared/testing/extensionApi/testingApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    normalizeTestFinishedEvent,
    normalizeTestOutputEvent,
    normalizeTestingDiscoverRequest,
    normalizeTestingHostResult,
    normalizeTestingRunRequest,
    normalizeTestingStopRequest,
} from "../model/testingApiNormalizers";

const TESTING_REQUEST_TIMEOUT_MS = 10_000;

interface TestingEventListener<Event> {
    rendererId: number | null;
    listener: (event: Event) => void;
}

export interface TestingHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: TestingApiHostRequest,
    ) => boolean;
}

export interface TestingHost {
    discover(
        rendererId: number | null,
        request?: unknown,
    ): Promise<TestDiscoveryResult>;
    run(rendererId: number | null, request: unknown): Promise<TestRunResult>;
    stop(
        rendererId: number | null,
        request?: unknown,
    ): Promise<TestStopResult>;
    onOutput(
        extensionId: string,
        rendererId: number | null,
        listener: (event: TestOutputEvent) => void,
    ): TestingDisposable;
    onFinished(
        extensionId: string,
        rendererId: number | null,
        listener: (event: TestFinishedEvent) => void,
    ): TestingDisposable;
    openTestExplorer(rendererId: number | null): Promise<TestingActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const addListener = <Event>(
    listeners: Map<string, Set<TestingEventListener<Event>>>,
    extensionId: string,
    rendererId: number | null,
    listener: (event: Event) => void,
): TestingDisposable => {
    if (typeof listener !== "function") {
        throw new Error("Testing event listener must be a function.");
    }
    let extensionListeners = listeners.get(extensionId);
    if (!extensionListeners) {
        extensionListeners = new Set();
        listeners.set(extensionId, extensionListeners);
    }
    const record: TestingEventListener<Event> = { rendererId, listener };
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
    listeners: Map<string, Set<TestingEventListener<Event>>>,
    rendererId: number,
    event: Event,
) => {
    for (const extensionListeners of listeners.values()) {
        for (const record of [...extensionListeners]) {
            // Listeners registered during a renderer-scoped activation only
            // observe that window's test stream. Null renderer ids fall back to
            // all windows instead of becoming permanently silent.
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

export const createTestingHost = (
    deps: TestingHostDependencies,
): TestingHost => {
    const outputListeners = new Map<
        string,
        Set<TestingEventListener<TestOutputEvent>>
    >();
    const finishedListeners = new Map<
        string,
        Set<TestingEventListener<TestFinishedEvent>>
    >();
    const bridge = createRendererRequestHost<
        TestingApiHostPayload,
        TestingApiHostResult
    >({
        timeoutMs: TESTING_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The testing host did not respond in time.",
        unavailableMessage: "No renderer window is available for testing.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeTestingHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload carries the operation and validated test request. The
            // bridge only adds the correlation id echoed by the renderer.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            } as TestingApiHostRequest);
        },
    });

    const request = (
        rendererId: number | null,
        payload: TestingApiHostPayload,
    ) => bridge.request(rendererId, payload);

    const discover = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<TestDiscoveryResult> => {
        const normalized = normalizeTestingDiscoverRequest(rawRequest);
        if (!normalized.ok) {
            return {
                ok: false,
                message: normalized.message,
                providers: [],
                items: [],
            };
        }
        const result = await request(rendererId, {
            operation: "discover",
            request: normalized.request,
        });
        if (result.discovery) return result.discovery;
        return {
            ok: false,
            message: result.message || "Test discovery failed.",
            providers: [],
            items: [],
        };
    };

    const run = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<TestRunResult> => {
        const normalized = normalizeTestingRunRequest(rawRequest);
        if (!normalized.ok) {
            return {
                ok: false,
                message: normalized.message,
                runId: null,
                provider: null,
            };
        }
        const result = await request(rendererId, {
            operation: "run",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            runId: result.run?.runId ?? null,
            provider: result.run?.provider ?? null,
            label: result.run?.label,
            targetId: result.run?.targetId,
        };
    };

    const stop = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<TestStopResult> => {
        const normalized = normalizeTestingStopRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message, stopped: 0 };
        }
        const result = await request(rendererId, {
            operation: "stop",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            stopped: result.stopped ?? 0,
        };
    };

    const openTestExplorer = async (
        rendererId: number | null,
    ): Promise<TestingActionResult> => {
        const result = await request(rendererId, {
            operation: "openTestExplorer",
        });
        return { ok: result.ok, message: result.message };
    };

    const onOutput = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: TestOutputEvent) => void,
    ) => addListener(outputListeners, extensionId, rendererId, listener);

    const onFinished = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: TestFinishedEvent) => void,
    ) => addListener(finishedListeners, extensionId, rendererId, listener);

    const handleEvent = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw)) return;
        if (raw.event === "test-output") {
            const event = normalizeTestOutputEvent(raw.payload);
            if (event) notifyListeners(outputListeners, rendererId, event);
            return;
        }
        if (raw.event === "test-finished") {
            const event = normalizeTestFinishedEvent(raw.payload);
            if (event) notifyListeners(finishedListeners, rendererId, event);
        }
    };

    return {
        discover,
        run,
        stop,
        onOutput,
        onFinished,
        openTestExplorer,
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
        handleEvent,
        releaseExtension: (extensionId) => {
            outputListeners.delete(extensionId);
            finishedListeners.delete(extensionId);
        },
    };
};

let configuredTestingHost: TestingHost | null = null;

export const configureTestingHost = (host: TestingHost | null) => {
    configuredTestingHost = host;
};

export const getTestingHost = () => configuredTestingHost;
