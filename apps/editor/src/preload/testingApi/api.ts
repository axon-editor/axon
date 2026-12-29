/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { TESTING_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    TestingApiEventMessage,
    TestingApiHostRequest,
    TestingApiHostResponse,
    TestingApiHostResult,
} from "../../shared/testing/extensionApi/testingApi";

export const testingApiBridge = {
    onTestingApiRequest: (
        callback: (request: TestingApiHostRequest) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: TestingApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the testing host hook.
            callback(request);
        };
        ipcRenderer.on(TESTING_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(
                TESTING_API_IPC_CHANNELS.request,
                listener,
            );
        };
    },
    reportTestingApiResult: (
        requestId: string,
        result: TestingApiHostResult,
    ): void => {
        // Results cover discovery, runs, stops, and UI opens. Pairing the
        // request id keeps overlapping testing operations isolated.
        const response: TestingApiHostResponse = { requestId, result };
        ipcRenderer.send(TESTING_API_IPC_CHANNELS.result, response);
    },
    reportTestingApiEvent: (message: TestingApiEventMessage): void => {
        // Test output and finish events flow renderer to main so main can scope
        // delivery to listeners registered for this renderer window.
        ipcRenderer.send(TESTING_API_IPC_CHANNELS.event, message);
    },
};
