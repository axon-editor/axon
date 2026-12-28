/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { GIT_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    GitApiHostRequest,
    GitApiHostResponse,
    GitApiHostResult,
} from "../../shared/git/extensionApi/gitApi";

export const gitApiBridge = {
    onGitApiRequest: (callback: (request: GitApiHostRequest) => void) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: GitApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the Git host hook.
            callback(request);
        };
        ipcRenderer.on(GIT_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(GIT_API_IPC_CHANNELS.request, listener);
        };
    },
    reportGitApiResult: (requestId: string, result: GitApiHostResult): void => {
        // Results cover repository queries, actions, and UI opens. Pairing the
        // request id prevents concurrent Git operations from resolving each other.
        const response: GitApiHostResponse = { requestId, result };
        ipcRenderer.send(GIT_API_IPC_CHANNELS.result, response);
    },
};
