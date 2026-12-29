/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    TaskFinishedEvent,
    TaskOutputEvent,
    WorkspaceTask,
} from "@axon/tasks-api";
import type {
    TasksApiHostRequest,
    TasksApiHostResult,
} from "../../../../shared/tasks/extensionApi/tasksApi";
import { createTasksHost } from "./tasksHost";

const RENDERER_ID = 71;
const OTHER_RENDERER_ID = 72;
const EXTENSION_ID = "axon.test.tasks";
const OTHER_EXTENSION_ID = "axon.other.tasks";
const TASK: WorkspaceTask = {
    id: "npm:test",
    kind: "npm",
    label: "npm run test",
    detail: "Run the test npm script",
};

const resultFor = (request: TasksApiHostRequest): TasksApiHostResult => {
    if (request.operation === "list") {
        return { ok: true, message: "Listed tasks.", tasks: [TASK] };
    }
    if (request.operation === "run") {
        return {
            ok: true,
            message: "Started task.",
            runId: "run-1",
            task: TASK,
        };
    }
    if (request.operation === "stop") {
        return { ok: true, message: "Stopped task run." };
    }
    return { ok: true, message: "Opened Task Runner." };
};

const createRespondingHost = () => {
    const requests: TasksApiHostRequest[] = [];
    const host = createTasksHost({
        sendToRenderer: (rendererId, request) => {
            expect(rendererId).toBe(RENDERER_ID);
            requests.push(request);
            queueMicrotask(() => {
                host.handleResult(rendererId, {
                    requestId: request.requestId,
                    result: resultFor(request),
                });
            });
            return true;
        },
    });
    return { host, requests };
};

describe("TasksHost", () => {
    it("routes list, run, stop, and Task Runner opens", async () => {
        const { host, requests } = createRespondingHost();

        await expect(host.list(RENDERER_ID, {})).resolves.toEqual([TASK]);
        await expect(
            host.run(RENDERER_ID, { taskId: "npm:test" }),
        ).resolves.toEqual({
            ok: true,
            message: "Started task.",
            runId: "run-1",
            task: TASK,
        });
        await expect(
            host.stop(RENDERER_ID, { runId: "run-1" }),
        ).resolves.toEqual({ ok: true, message: "Stopped task run." });
        await expect(host.stop(RENDERER_ID, {})).resolves.toEqual({
            ok: true,
            message: "Stopped task run.",
        });
        await expect(host.openTaskRunner(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened Task Runner.",
        });

        expect(requests.map((request) => request.operation)).toEqual([
            "list",
            "run",
            "stop",
            "stop",
            "openTaskRunner",
        ]);
        expect(requests[1]).toMatchObject({
            operation: "run",
            request: { taskId: "npm:test" },
        });
        expect(requests[2]).toMatchObject({
            operation: "stop",
            request: { runId: "run-1" },
        });
        expect(requests[3]).toMatchObject({
            operation: "stop",
            request: {},
        });
    });

    it("rejects malformed requests before sending them", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createTasksHost({ sendToRenderer });

        await expect(host.run(RENDERER_ID, {})).resolves.toEqual({
            ok: false,
            message: "Task id is required.",
        });
        await expect(
            host.run(RENDERER_ID, { taskId: "npm:test", rootPath: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "Task root path must be a non-empty string.",
        });
        await expect(
            host.stop(RENDERER_ID, { runId: "  " }),
        ).resolves.toEqual({
            ok: false,
            message: "Task run id cannot be empty.",
        });
        await expect(
            host.list(RENDERER_ID, { rootPath: 42 }),
        ).resolves.toEqual([]);
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns empty list and failure results without a renderer", async () => {
        const host = createTasksHost({ sendToRenderer: () => false });
        await expect(host.list(RENDERER_ID)).resolves.toEqual([]);
        await expect(
            host.run(RENDERER_ID, { taskId: "npm:test" }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for tasks.",
        });
        await expect(host.openTaskRunner(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for tasks.",
        });
    });

    it("scopes output and finish events by renderer and cleans up listeners", () => {
        const host = createTasksHost({ sendToRenderer: () => true });
        const output = vi.fn();
        const finished = vi.fn();
        const otherOutput = vi.fn();
        const nullOutput = vi.fn();
        const firstOutput = host.onOutput(EXTENSION_ID, RENDERER_ID, output);
        host.onFinished(EXTENSION_ID, RENDERER_ID, finished);
        host.onOutput(OTHER_EXTENSION_ID, OTHER_RENDERER_ID, otherOutput);
        host.onOutput(OTHER_EXTENSION_ID, null, nullOutput);

        const outputEvent: TaskOutputEvent = {
            runId: "run-1",
            taskId: TASK.id,
            label: TASK.label,
            stream: "stdout",
            line: "ok",
        };
        const finishedEvent: TaskFinishedEvent = {
            runId: "run-1",
            taskId: TASK.id,
            label: TASK.label,
            exitCode: 0,
            signal: null,
        };
        host.handleEvent(RENDERER_ID, {
            event: "task-output",
            payload: outputEvent,
        });
        host.handleEvent(RENDERER_ID, {
            event: "task-finished",
            payload: finishedEvent,
        });

        expect(output).toHaveBeenCalledWith(outputEvent);
        expect(nullOutput).toHaveBeenCalledWith(outputEvent);
        expect(finished).toHaveBeenCalledWith(finishedEvent);
        expect(otherOutput).not.toHaveBeenCalled();

        firstOutput.dispose();
        host.handleEvent(RENDERER_ID, {
            event: "task-output",
            payload: outputEvent,
        });
        expect(output).toHaveBeenCalledTimes(1);
        expect(nullOutput).toHaveBeenCalledTimes(2);

        host.handleEvent(RENDERER_ID, {
            event: "task-output",
            payload: { ...outputEvent, stream: "invalid" },
        });
        expect(nullOutput).toHaveBeenCalledTimes(2);

        host.releaseExtension(OTHER_EXTENSION_ID);
        host.handleEvent(OTHER_RENDERER_ID, {
            event: "task-output",
            payload: outputEvent,
        });
        expect(otherOutput).not.toHaveBeenCalled();
    });
});
