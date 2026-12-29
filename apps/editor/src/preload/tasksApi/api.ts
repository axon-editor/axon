/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { TASKS_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    TasksApiEventMessage,
    TasksApiHostRequest,
    TasksApiHostResponse,
    TasksApiHostResult,
} from "../../shared/tasks/extensionApi/tasksApi";

export const tasksApiBridge = {
    onTasksApiRequest: (
        callback: (request: TasksApiHostRequest) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: TasksApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the tasks host hook.
            callback(request);
        };
        ipcRenderer.on(TASKS_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(TASKS_API_IPC_CHANNELS.request, listener);
        };
    },
    reportTasksApiResult: (
        requestId: string,
        result: TasksApiHostResult,
    ): void => {
        // Results cover task lists, runs, stops, and UI opens. Pairing the
        // request id keeps overlapping task operations isolated.
        const response: TasksApiHostResponse = { requestId, result };
        ipcRenderer.send(TASKS_API_IPC_CHANNELS.result, response);
    },
    reportTasksApiEvent: (message: TasksApiEventMessage): void => {
        // Task output and finish events flow renderer to main so main can scope
        // delivery to listeners registered for this renderer window.
        ipcRenderer.send(TASKS_API_IPC_CHANNELS.event, message);
    },
};
