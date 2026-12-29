/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    TaskActionResult,
    TaskFinishedEvent,
    TaskOutputEvent,
    TaskRunResult,
    TasksDisposable,
    WorkspaceTask,
} from "@axon/tasks-api";
import type {
    TasksApiHostPayload,
    TasksApiHostRequest,
    TasksApiHostResult,
} from "../../../../shared/tasks/extensionApi/tasksApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    normalizeTaskFinishedEvent,
    normalizeTaskOutputEvent,
    normalizeTaskRunRequest,
    normalizeTaskStopRequest,
    normalizeTasksHostResult,
    normalizeTasksListRequest,
} from "../model/tasksApiNormalizers";

const TASKS_REQUEST_TIMEOUT_MS = 10_000;

interface TasksEventListener<Event> {
    rendererId: number | null;
    listener: (event: Event) => void;
}

export interface TasksHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: TasksApiHostRequest,
    ) => boolean;
}

export interface TasksHost {
    list(
        rendererId: number | null,
        request?: unknown,
    ): Promise<WorkspaceTask[]>;
    run(rendererId: number | null, request: unknown): Promise<TaskRunResult>;
    stop(
        rendererId: number | null,
        request?: unknown,
    ): Promise<TaskActionResult>;
    onOutput(
        extensionId: string,
        rendererId: number | null,
        listener: (event: TaskOutputEvent) => void,
    ): TasksDisposable;
    onFinished(
        extensionId: string,
        rendererId: number | null,
        listener: (event: TaskFinishedEvent) => void,
    ): TasksDisposable;
    openTaskRunner(rendererId: number | null): Promise<TaskActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const addListener = <Event>(
    listeners: Map<string, Set<TasksEventListener<Event>>>,
    extensionId: string,
    rendererId: number | null,
    listener: (event: Event) => void,
): TasksDisposable => {
    if (typeof listener !== "function") {
        throw new Error("Task event listener must be a function.");
    }
    let extensionListeners = listeners.get(extensionId);
    if (!extensionListeners) {
        extensionListeners = new Set();
        listeners.set(extensionId, extensionListeners);
    }
    const record: TasksEventListener<Event> = { rendererId, listener };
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
    listeners: Map<string, Set<TasksEventListener<Event>>>,
    rendererId: number,
    event: Event,
) => {
    for (const extensionListeners of listeners.values()) {
        for (const record of [...extensionListeners]) {
            // Listeners registered during a renderer-scoped activation only
            // observe that window's task stream. Null renderer ids fall back to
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

export const createTasksHost = (deps: TasksHostDependencies): TasksHost => {
    const outputListeners = new Map<
        string,
        Set<TasksEventListener<TaskOutputEvent>>
    >();
    const finishedListeners = new Map<
        string,
        Set<TasksEventListener<TaskFinishedEvent>>
    >();
    const bridge = createRendererRequestHost<
        TasksApiHostPayload,
        TasksApiHostResult
    >({
        timeoutMs: TASKS_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The tasks host did not respond in time.",
        unavailableMessage: "No renderer window is available for tasks.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeTasksHostResult,
        send: (rendererId, requestId, payload) => {
            // The payload carries the operation and validated task request. The
            // bridge only adds the correlation id echoed by the renderer.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            } as TasksApiHostRequest);
        },
    });

    const request = (rendererId: number | null, payload: TasksApiHostPayload) =>
        bridge.request(rendererId, payload);

    const list = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<WorkspaceTask[]> => {
        const normalized = normalizeTasksListRequest(rawRequest);
        if (!normalized.ok) return [];
        const result = await request(rendererId, {
            operation: "list",
            request: normalized.request,
        });
        return result.ok ? (result.tasks ?? []) : [];
    };

    const run = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<TaskRunResult> => {
        const normalized = normalizeTaskRunRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await request(rendererId, {
            operation: "run",
            request: normalized.request,
        });
        return {
            ok: result.ok,
            message: result.message,
            runId: result.runId,
            task: result.task,
        };
    };

    const stop = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<TaskActionResult> => {
        const normalized = normalizeTaskStopRequest(rawRequest);
        if (!normalized.ok) {
            return { ok: false, message: normalized.message };
        }
        const result = await request(rendererId, {
            operation: "stop",
            request: normalized.request,
        });
        return { ok: result.ok, message: result.message };
    };

    const openTaskRunner = async (
        rendererId: number | null,
    ): Promise<TaskActionResult> => {
        const result = await request(rendererId, {
            operation: "openTaskRunner",
        });
        return { ok: result.ok, message: result.message };
    };

    const onOutput = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: TaskOutputEvent) => void,
    ) => addListener(outputListeners, extensionId, rendererId, listener);

    const onFinished = (
        extensionId: string,
        rendererId: number | null,
        listener: (event: TaskFinishedEvent) => void,
    ) => addListener(finishedListeners, extensionId, rendererId, listener);

    const handleEvent = (rendererId: number, raw: unknown) => {
        if (!isRecord(raw)) return;
        if (raw.event === "task-output") {
            const event = normalizeTaskOutputEvent(raw.payload);
            if (event) notifyListeners(outputListeners, rendererId, event);
            return;
        }
        if (raw.event === "task-finished") {
            const event = normalizeTaskFinishedEvent(raw.payload);
            if (event) notifyListeners(finishedListeners, rendererId, event);
        }
    };

    return {
        list,
        run,
        stop,
        onOutput,
        onFinished,
        openTaskRunner,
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

let configuredTasksHost: TasksHost | null = null;

export const configureTasksHost = (host: TasksHost | null) => {
    configuredTasksHost = host;
};

export const getTasksHost = () => configuredTasksHost;
