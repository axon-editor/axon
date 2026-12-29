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
} from "@axon/tasks-api";

export type {
    TaskFinishedEvent,
    TaskOutputEvent,
    TaskStopRequest,
    TasksListRequest,
    TaskRunRequest,
    WorkspaceTask,
};

export type TasksApiHostPayload =
    | { operation: "list"; request: TasksListRequest }
    | { operation: "run"; request: TaskRunRequest }
    | { operation: "stop"; request: TaskStopRequest }
    | { operation: "openTaskRunner" };

export type TasksApiHostRequest = TasksApiHostPayload & {
    requestId: string;
};

export interface TasksApiHostResult {
    ok: boolean;
    message: string;
    tasks?: WorkspaceTask[];
    runId?: string;
    task?: WorkspaceTask;
}

export interface TasksApiHostResponse {
    requestId: string;
    result: TasksApiHostResult;
}

export type TasksApiEventMessage =
    | { event: "task-output"; payload: TaskOutputEvent }
    | { event: "task-finished"; payload: TaskFinishedEvent };
