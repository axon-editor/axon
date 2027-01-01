/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { TOAST_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    ToastApiHostRequest,
    ToastApiHostResponse,
    ToastApiHostResult,
    ToastOpenMarkdownRequest,
    ToastOpenMarkdownResult,
} from "../../shared/toast/extensionApi/toastApi";

export const toastApiBridge = {
    onToastApiRequest: (callback: (request: ToastApiHostRequest) => void) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: ToastApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the toast host hook.
            callback(request);
        };
        ipcRenderer.on(TOAST_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(TOAST_API_IPC_CHANNELS.request, listener);
        };
    },
    reportToastApiResult: (
        requestId: string,
        result: ToastApiHostResult,
    ): void => {
        // Results cover both show and dismiss. Pairing the request id keeps
        // overlapping toast operations isolated.
        const response: ToastApiHostResponse = { requestId, result };
        ipcRenderer.send(TOAST_API_IPC_CHANNELS.result, response);
    },
    openToastMarkdown: (
        request: ToastOpenMarkdownRequest,
    ): Promise<ToastOpenMarkdownResult> =>
        // Remote Markdown is fetched in main because the renderer CSP blocks
        // arbitrary https connections and the host owns size and timeout limits.
        ipcRenderer.invoke(TOAST_API_IPC_CHANNELS.openMarkdown, request),
};
