/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type { WorkspaceTask } from "@axon/tasks-api";
import type {
    TasksApiHostRequest,
    TasksApiHostResult,
} from "@axon-editor/shared/tasks/extensionApi/tasksApi";
import {
    resolveTasksRoot,
    type TasksWorkspaceRoot,
} from "../model/tasksApiModel";

interface UseTasksApiHostOptions {
    folderPath: string | null;
    handleRunWorkspaceTask: (
        task: WorkspaceTask,
        rootPath?: string,
    ) => Promise<{ runId: string; task: WorkspaceTask } | null>;
    setTaskRunnerOpen: (open: boolean) => void;
    workspaceRoots: TasksWorkspaceRoot[];
    workspaceTrusted: boolean;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatTasksError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

export const useTasksApiHost = ({
    folderPath,
    handleRunWorkspaceTask,
    setTaskRunnerOpen,
    workspaceRoots,
    workspaceTrusted,
}: UseTasksApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: TasksApiHostRequest) => {
            const respond = (result: TasksApiHostResult) => {
                // Main holds the extension promise open until this request id is
                // acknowledged, so every branch must report a result explicitly.
                window.axon.reportTasksApiResult(request.requestId, result);
            };
            const fail = (message: string) => respond({ ok: false, message });

            if (!folderPath) {
                fail("Open a workspace before using tasks.");
                return;
            }
            if (!workspaceTrusted) {
                fail("Tasks are disabled until this workspace is trusted.");
                return;
            }

            if (request.operation === "list") {
                const resolved = resolveTasksRoot(
                    request.request.rootPath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolved.ok) {
                    fail(resolved.message);
                    return;
                }
                try {
                    const tasks = await window.axon.listWorkspaceTasks(
                        resolved.path,
                    );
                    respond({
                        ok: true,
                        message: "Listed workspace tasks.",
                        tasks,
                    });
                } catch (error) {
                    fail(
                        formatTasksError(error, "Failed to list tasks."),
                    );
                }
                return;
            }

            if (request.operation === "run") {
                const resolved = resolveTasksRoot(
                    request.request.rootPath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolved.ok) {
                    fail(resolved.message);
                    return;
                }
                try {
                    const tasks = await window.axon.listWorkspaceTasks(
                        resolved.path,
                    );
                    const task = tasks.find(
                        (candidate) =>
                            candidate.id === request.request.taskId,
                    );
                    if (!task) {
                        fail("Task is no longer available in this workspace.");
                        return;
                    }
                    const result = await handleRunWorkspaceTask(
                        task,
                        resolved.path,
                    );
                    if (!result) {
                        fail(`Failed to start ${task.label}.`);
                        return;
                    }
                    respond({
                        ok: true,
                        message: `Started ${task.label}.`,
                        runId: result.runId,
                        task: result.task,
                    });
                } catch (error) {
                    fail(formatTasksError(error, "Failed to start task."));
                }
                return;
            }

            if (request.operation === "stop") {
                try {
                    const result = await window.axon.stopWorkspaceTask(
                        request.request.runId,
                    );
                    respond({ ok: result.ok, message: result.message });
                } catch (error) {
                    fail(formatTasksError(error, "Failed to stop task."));
                }
                return;
            }

            setTaskRunnerOpen(true);
            respond({
                ok: true,
                message: "Opened Task Runner.",
            });
        },
        [
            folderPath,
            handleRunWorkspaceTask,
            setTaskRunnerOpen,
            workspaceRoots,
            workspaceTrusted,
        ],
    );

    useEffect(() => {
        const cleanup = window.axon.onTasksApiRequest((request) => {
            // Keep the IPC listener synchronous while task list, run, and stop
            // operations report their acknowledgement later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);

    useEffect(() => {
        const cleanupOutput = window.axon.onTaskOutput((event) => {
            window.axon.reportTasksApiEvent({
                event: "task-output",
                payload: event,
            });
        });
        const cleanupFinished = window.axon.onTaskFinished((event) => {
            window.axon.reportTasksApiEvent({
                event: "task-finished",
                payload: event,
            });
        });
        return () => {
            cleanupOutput();
            cleanupFinished();
        };
    }, []);
};
