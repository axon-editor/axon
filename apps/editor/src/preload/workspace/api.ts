/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { WORKSPACE_API_IPC_CHANNELS } from "@axon/ipc";
import type { WorkspaceFilesChangedEvent } from "@axon/workspace-api";
import type {
    WorkspaceApiFileChangeMessage,
    WorkspaceApiHostRequest,
    WorkspaceApiHostResponse,
    WorkspaceApiHostResult,
} from "../../shared/workspace/extensionApi/workspaceApi";

export const workspaceApiBridge = {
    onWorkspaceApiRequest: (
        callback: (request: WorkspaceApiHostRequest) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: WorkspaceApiHostRequest,
        ) => {
            // Main waits for the renderer's result on this request id before the
            // extension promise resolves, so the full envelope reaches the host.
            callback(request);
        };
        ipcRenderer.on(WORKSPACE_API_IPC_CHANNELS.request, listener);
        return () =>
            ipcRenderer.removeListener(
                WORKSPACE_API_IPC_CHANNELS.request,
                listener,
            );
    },
    reportWorkspaceApiResult: (
        requestId: string,
        result: WorkspaceApiHostResult,
    ): void => {
        // Results cover roots, directory listings, files, searches, and indexes.
        // Pairing the request id keeps overlapping workspace operations isolated.
        const response: WorkspaceApiHostResponse = { requestId, result };
        ipcRenderer.send(WORKSPACE_API_IPC_CHANNELS.result, response);
    },
    reportWorkspaceApiFileChange: (
        event: WorkspaceFilesChangedEvent,
    ): void => {
        // File watcher events flow renderer to main so main can scope delivery to
        // extensions that registered listeners for this renderer window.
        const message: WorkspaceApiFileChangeMessage = {
            event: "files-changed",
            payload: event,
        };
        ipcRenderer.send(WORKSPACE_API_IPC_CHANNELS.event, message);
    },
};
