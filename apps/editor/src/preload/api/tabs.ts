/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { TABS_IPC_CHANNELS } from "@axon/ipc";
import type {
    TabsHostRequest,
    TabsHostResponse,
    TabsHostResult,
} from "../../shared/tabs/tabs";

export const tabsBridge = {
    onTabsHostRequest: (callback: (request: TabsHostRequest) => void) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: TabsHostRequest,
        ) => {
            // The request id is part of the envelope so the renderer can acknowledge
            // the exact operation that main is waiting on.
            callback(request);
        };
        ipcRenderer.on(TABS_IPC_CHANNELS.request, listener);
        return () =>
            ipcRenderer.removeListener(TABS_IPC_CHANNELS.request, listener);
    },
    reportTabsHostResult: (requestId: string, result: TabsHostResult): void => {
        // Tabs host requests resolve in main only after this response arrives. Keep
        // the request id paired with the result even for query operations.
        const response: TabsHostResponse = { requestId, result };
        ipcRenderer.send(TABS_IPC_CHANNELS.result, response);
    },
};
