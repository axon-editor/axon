/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    TaskFinishedEvent,
    TaskOutputEvent,
    TaskStopRequest,
    TasksListRequest,
    TaskRunRequest,
    WorkspaceTask,
    WorkspaceTaskKind,
} from "@axon/tasks-api";
import type { TasksApiHostResult } from "../../../../shared/tasks/extensionApi/tasksApi";

type Validation<T> =
    | { ok: true; request: T }
    | { ok: false; message: string };

const TASK_KINDS = new Set<WorkspaceTaskKind>(["npm", "go", "cargo"]);
const OUTPUT_STREAMS = new Set<TaskOutputEvent["stream"]>([
    "stdout",
    "stderr",
    "system",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const readOptionalRootPath = (
    raw: unknown,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, value: undefined };
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: "Task root path must be a non-empty string." };
    }
    return { ok: true, value: raw.trim() };
};

export const normalizeTasksListRequest = (
    raw: unknown,
): Validation<TasksListRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A tasks request must be an object." };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request:
            rootPath.value === undefined ? {} : { rootPath: rootPath.value },
    };
};

export const normalizeTaskRunRequest = (
    raw: unknown,
): Validation<TaskRunRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A task run request must be an object." };
    }
    if (typeof raw.taskId !== "string" || raw.taskId.trim() === "") {
        return { ok: false, message: "Task id is required." };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: {
            taskId: raw.taskId.trim(),
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

export const normalizeTaskStopRequest = (
    raw: unknown,
): Validation<TaskStopRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A task stop request must be an object." };
    }
    if (raw.runId === undefined || raw.runId === null) {
        return { ok: true, request: {} };
    }
    if (typeof raw.runId !== "string" || raw.runId.trim() === "") {
        return { ok: false, message: "Task run id cannot be empty." };
    }
    return { ok: true, request: { runId: raw.runId.trim() } };
};

export const normalizeTaskOutputEvent = (
    raw: unknown,
): TaskOutputEvent | null => {
    if (!isRecord(raw)) return null;
    if (
        typeof raw.runId !== "string" ||
        typeof raw.taskId !== "string" ||
        typeof raw.label !== "string" ||
        typeof raw.stream !== "string" ||
        !OUTPUT_STREAMS.has(raw.stream as TaskOutputEvent["stream"]) ||
        typeof raw.line !== "string"
    ) {
        return null;
    }
    return {
        runId: raw.runId,
        taskId: raw.taskId,
        label: raw.label,
        stream: raw.stream as TaskOutputEvent["stream"],
        line: raw.line,
    };
};

export const normalizeTaskFinishedEvent = (
    raw: unknown,
): TaskFinishedEvent | null => {
    if (!isRecord(raw)) return null;
    if (
        typeof raw.runId !== "string" ||
        typeof raw.taskId !== "string" ||
        typeof raw.label !== "string" ||
        (raw.exitCode !== null &&
            (typeof raw.exitCode !== "number" ||
                !Number.isInteger(raw.exitCode))) ||
        (raw.signal !== null && typeof raw.signal !== "string")
    ) {
        return null;
    }
    return {
        runId: raw.runId,
        taskId: raw.taskId,
        label: raw.label,
        exitCode: raw.exitCode,
        signal: raw.signal,
    };
};

const normalizeTask = (raw: unknown): WorkspaceTask | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        typeof raw.kind !== "string" ||
        !TASK_KINDS.has(raw.kind as WorkspaceTaskKind) ||
        typeof raw.label !== "string" ||
        typeof raw.detail !== "string"
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        kind: raw.kind as WorkspaceTaskKind,
        label: raw.label,
        detail: raw.detail,
    };
};

export const normalizeTasksHostResult = (raw: unknown): TasksApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The tasks host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Task operation failed.";
    const result: TasksApiHostResult = { ok: raw.ok, message };
    if (Array.isArray(raw.tasks)) {
        result.tasks = raw.tasks
            .map(normalizeTask)
            .filter((task): task is WorkspaceTask => task !== undefined);
    }
    if (typeof raw.runId === "string") result.runId = raw.runId;
    const task = normalizeTask(raw.task);
    if (task) result.task = task;
    return result;
};
