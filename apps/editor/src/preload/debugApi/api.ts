/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { DEBUG_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    DebugApiEventMessage,
    DebugApiHostRequest,
    DebugApiHostResponse,
    DebugApiHostResult,
} from "../../shared/debug/extensionApi/debugApi";

export const debugApiBridge = {
    onDebugApiRequest: (callback: (request: DebugApiHostRequest) => void) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: DebugApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the debug host hook.
            callback(request);
        };
        ipcRenderer.on(DEBUG_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(DEBUG_API_IPC_CHANNELS.request, listener);
        };
    },
    reportDebugApiResult: (
        requestId: string,
        result: DebugApiHostResult,
    ): void => {
        // Results cover adapter lists, session starts and stops, DAP requests,
        // and UI opens. Pairing the request id keeps overlapping debug
        // operations isolated.
        const response: DebugApiHostResponse = { requestId, result };
        ipcRenderer.send(DEBUG_API_IPC_CHANNELS.result, response);
    },
    reportDebugApiEvent: (message: DebugApiEventMessage): void => {
        // Session snapshot and close events flow renderer to main so main can
        // scope delivery to listeners registered for this renderer window.
        ipcRenderer.send(DEBUG_API_IPC_CHANNELS.event, message);
    },
};
