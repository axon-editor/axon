/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { TERMINAL_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    TerminalApiEvent,
    TerminalApiHostRequest,
    TerminalApiHostResponse,
    TerminalApiHostResult,
} from "../../shared/terminal/terminalApi";

export const terminalApiBridge = {
    onTerminalApiRequest: (
        callback: (request: TerminalApiHostRequest) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: TerminalApiHostRequest,
        ) => {
            // Main holds the extension call open until the renderer reports this
            // request id back, so the full envelope reaches the terminal host hook.
            callback(request);
        };
        ipcRenderer.on(TERMINAL_API_IPC_CHANNELS.request, listener);
        return () =>
            ipcRenderer.removeListener(
                TERMINAL_API_IPC_CHANNELS.request,
                listener,
            );
    },
    reportTerminalApiResult: (
        requestId: string,
        result: TerminalApiHostResult,
    ): void => {
        // Results include create/list payloads as well as action failures. Keeping
        // the request id paired with the result prevents cross-request races.
        const response: TerminalApiHostResponse = { requestId, result };
        ipcRenderer.send(TERMINAL_API_IPC_CHANNELS.result, response);
    },
    reportTerminalApiEvent: (event: TerminalApiEvent): void => {
        // Only extension-managed sessions emit events. Main still checks session
        // ownership before notifying extension listeners.
        ipcRenderer.send(TERMINAL_API_IPC_CHANNELS.event, event);
    },
};
