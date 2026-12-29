/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { WEBVIEW_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    WebviewApiHostRequest,
    WebviewApiHostResponse,
    WebviewApiHostResult,
} from "../../shared/webview/extensionApi/webviewApi";

export const webviewApiBridge = {
    onWebviewApiRequest: (
        callback: (request: WebviewApiHostRequest) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: WebviewApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the webview host hook.
            callback(request);
        };
        ipcRenderer.on(WEBVIEW_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(
                WEBVIEW_API_IPC_CHANNELS.request,
                listener,
            );
        };
    },
    reportWebviewApiResult: (
        requestId: string,
        result: WebviewApiHostResult,
    ): void => {
        // Pairing the request id keeps overlapping webview open requests
        // isolated when a window opens more than one extension surface.
        const response: WebviewApiHostResponse = { requestId, result };
        ipcRenderer.send(WEBVIEW_API_IPC_CHANNELS.result, response);
    },
};
