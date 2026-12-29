/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Tasks API contract. Extensions list, start, and stop workspace tasks with
// serializable values; Axon owns task discovery, command validation, child
// process lifecycle, Output panel routing, and the Task Runner modal. This
// package is separate from the extension lifecycle contract so task ownership
// stays with its own API.

export type WorkspaceTaskKind = "npm" | "go" | "cargo";

export interface WorkspaceTask {
    id: string;
    kind: WorkspaceTaskKind;
    label: string;
    detail: string;
}

export interface TaskOutputEvent {
    runId: string;
    taskId: string;
    label: string;
    stream: "stdout" | "stderr" | "system";
    line: string;
}

export interface TaskFinishedEvent {
    runId: string;
    taskId: string;
    label: string;
    exitCode: number | null;
    signal: string | null;
}

export interface TasksDisposable {
    dispose(): void;
}

export interface TasksListRequest {
    rootPath?: string;
}

export interface TaskRunRequest {
    taskId: string;
    rootPath?: string;
}

export interface TaskStopRequest {
    runId?: string;
}

export interface TaskRunResult {
    ok: boolean;
    message: string;
    runId?: string;
    task?: WorkspaceTask;
}

export interface TaskActionResult {
    ok: boolean;
    message: string;
}

export interface TasksRegistry {
    // Queries, runs, stops, and events are scoped to the renderer window that
    // invoked the extension. Main validates requests and routes work back to
    // that renderer so extensions never receive child processes or DOM handles.
    list(request?: TasksListRequest): Promise<WorkspaceTask[]>;
    run(request: TaskRunRequest): Promise<TaskRunResult>;
    stop(request?: TaskStopRequest): Promise<TaskActionResult>;
    onOutput(listener: (event: TaskOutputEvent) => void): TasksDisposable;
    onFinished(listener: (event: TaskFinishedEvent) => void): TasksDisposable;
    openTaskRunner(): Promise<TaskActionResult>;
}
