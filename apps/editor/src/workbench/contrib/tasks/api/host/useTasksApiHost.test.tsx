/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import type {
    TaskFinishedEvent,
    TaskOutputEvent,
    WorkspaceTask,
} from "@axon/tasks-api";
import type {
    TasksApiHostRequest,
    TasksApiHostResult,
} from "@axon-editor/shared/tasks/extensionApi/tasksApi";
import { useTasksApiHost } from "./useTasksApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const ROOTS = [{ path: "/workspace" }];
const TASK: WorkspaceTask = {
    id: "npm:test",
    kind: "npm",
    label: "npm run test",
    detail: "Run the test npm script",
};

interface HarnessProps {
    folderPath?: string | null;
    handleRunWorkspaceTask?: (
        task: WorkspaceTask,
        rootPath?: string,
    ) => Promise<{ runId: string; task: WorkspaceTask } | null>;
    setTaskRunnerOpen?: (open: boolean) => void;
    workspaceTrusted?: boolean;
}

const Harness = ({
    folderPath = "/workspace",
    handleRunWorkspaceTask = async () => ({ runId: "run-1", task: TASK }),
    setTaskRunnerOpen = () => undefined,
    workspaceTrusted = true,
}: HarnessProps) => {
    useTasksApiHost({
        folderPath,
        handleRunWorkspaceTask,
        setTaskRunnerOpen,
        workspaceRoots: ROOTS,
        workspaceTrusted,
    });
    return null;
};

describe("useTasksApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: TasksApiHostRequest) => void) | null;
    let outputListener: ((event: TaskOutputEvent) => void) | null;
    let finishedListener: ((event: TaskFinishedEvent) => void) | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let reportEvent: ReturnType<typeof vi.fn>;
    let listWorkspaceTasks: ReturnType<typeof vi.fn>;
    let stopWorkspaceTask: ReturnType<typeof vi.fn>;
    let originalAxon: unknown;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        originalAxon = window.axon;
        listener = null;
        outputListener = null;
        finishedListener = null;
        reportResult = vi.fn();
        reportEvent = vi.fn();
        listWorkspaceTasks = vi.fn(async () => [TASK]);
        stopWorkspaceTask = vi.fn(async (runId?: string) => ({
            ok: runId === "run-1",
            message: runId === "run-1" ? "Stopped task run." : "No run.",
        }));
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onTasksApiRequest: (
                    callback: (request: TasksApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportTasksApiResult: reportResult,
                reportTasksApiEvent: reportEvent,
                onTaskOutput: (callback: (event: TaskOutputEvent) => void) => {
                    outputListener = callback;
                    return () => {
                        outputListener = null;
                    };
                },
                onTaskFinished: (
                    callback: (event: TaskFinishedEvent) => void,
                ) => {
                    finishedListener = callback;
                    return () => {
                        finishedListener = null;
                    };
                },
                listWorkspaceTasks,
                stopWorkspaceTask,
            },
        });
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: originalAxon,
        });
    });

    const sendRequest = async (request: TasksApiHostRequest) => {
        if (!listener) throw new Error("Expected a tasks API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | TasksApiHostResult
            | undefined;
    };

    it("lists and starts tasks through the task runner action", async () => {
        const handleRunWorkspaceTask = vi.fn(async () => ({
            runId: "run-1",
            task: TASK,
        }));
        act(() =>
            root.render(
                <Harness handleRunWorkspaceTask={handleRunWorkspaceTask} />,
            ),
        );

        await sendRequest({
            requestId: "list-1",
            operation: "list",
            request: {},
        });
        expect(listWorkspaceTasks).toHaveBeenCalledWith("/workspace");
        expect(reportResult).toHaveBeenLastCalledWith("list-1", {
            ok: true,
            message: "Listed workspace tasks.",
            tasks: [TASK],
        });

        await sendRequest({
            requestId: "run-1",
            operation: "run",
            request: { taskId: TASK.id },
        });
        expect(handleRunWorkspaceTask).toHaveBeenCalledWith(
            TASK,
            "/workspace",
        );
        expect(reportResult).toHaveBeenLastCalledWith("run-1", {
            ok: true,
            message: "Started npm run test.",
            runId: "run-1",
            task: TASK,
        });
    });

    it("stops one run, stops all, and opens Task Runner", async () => {
        const setTaskRunnerOpen = vi.fn();
        act(() => root.render(<Harness setTaskRunnerOpen={setTaskRunnerOpen} />));

        await sendRequest({
            requestId: "stop-1",
            operation: "stop",
            request: { runId: "run-1" },
        });
        expect(stopWorkspaceTask).toHaveBeenCalledWith("run-1");
        expect(reportResult).toHaveBeenLastCalledWith("stop-1", {
            ok: true,
            message: "Stopped task run.",
        });

        await sendRequest({
            requestId: "stop-all",
            operation: "stop",
            request: {},
        });
        expect(stopWorkspaceTask).toHaveBeenLastCalledWith(undefined);

        await sendRequest({
            requestId: "open-1",
            operation: "openTaskRunner",
        });
        expect(setTaskRunnerOpen).toHaveBeenCalledWith(true);
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: true,
            message: "Opened Task Runner.",
        });
    });

    it("forwards output and finish events to the tasks host", () => {
        act(() => root.render(<Harness />));
        const output: TaskOutputEvent = {
            runId: "run-1",
            taskId: TASK.id,
            label: TASK.label,
            stream: "stdout",
            line: "ok",
        };
        const finished: TaskFinishedEvent = {
            runId: "run-1",
            taskId: TASK.id,
            label: TASK.label,
            exitCode: 0,
            signal: null,
        };
        outputListener?.(output);
        finishedListener?.(finished);
        expect(reportEvent).toHaveBeenNthCalledWith(1, {
            event: "task-output",
            payload: output,
        });
        expect(reportEvent).toHaveBeenNthCalledWith(2, {
            event: "task-finished",
            payload: finished,
        });
    });

    it("rejects untrusted workspaces, invalid roots, and missing tasks", async () => {
        act(() => root.render(<Harness workspaceTrusted={false} />));
        await sendRequest({
            requestId: "untrusted-1",
            operation: "list",
            request: {},
        });
        expect(reportResult).toHaveBeenLastCalledWith("untrusted-1", {
            ok: false,
            message: "Tasks are disabled until this workspace is trusted.",
        });

        act(() => root.render(<Harness />));
        await sendRequest({
            requestId: "outside-1",
            operation: "list",
            request: { rootPath: "/outside" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("outside-1", {
            ok: false,
            message: "The requested root is not an open workspace root.",
        });

        listWorkspaceTasks.mockResolvedValueOnce([]);
        await sendRequest({
            requestId: "missing-1",
            operation: "run",
            request: { taskId: "npm:missing" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("missing-1", {
            ok: false,
            message: "Task is no longer available in this workspace.",
        });
    });
});
