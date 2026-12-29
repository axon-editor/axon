/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { OUTPUT_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    OutputApiHostRequest,
    OutputApiHostResponse,
    OutputApiHostResult,
} from "../../shared/output/extensionApi/outputApi";

export const outputApiBridge = {
    onOutputApiRequest: (callback: (request: OutputApiHostRequest) => void) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: OutputApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the output host hook.
            callback(request);
        };
        ipcRenderer.on(OUTPUT_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(OUTPUT_API_IPC_CHANNELS.request, listener);
        };
    },
    reportOutputApiResult: (
        requestId: string,
        result: OutputApiHostResult,
    ): void => {
        // Results cover append, snapshot reads, and panel opens. Pairing the
        // request id keeps overlapping output operations isolated.
        const response: OutputApiHostResponse = { requestId, result };
        ipcRenderer.send(OUTPUT_API_IPC_CHANNELS.result, response);
    },
};
