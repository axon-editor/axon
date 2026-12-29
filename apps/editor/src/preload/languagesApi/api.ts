/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { LANGUAGES_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    LanguagesApiEventMessage,
    LanguagesApiHostRequest,
    LanguagesApiHostResponse,
    LanguagesApiHostResult,
} from "../../shared/languages/extensionApi/languagesApi";

export const languagesApiBridge = {
    onLanguagesApiRequest: (
        callback: (request: LanguagesApiHostRequest) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: LanguagesApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the languages host hook.
            callback(request);
        };
        ipcRenderer.on(LANGUAGES_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(
                LANGUAGES_API_IPC_CHANNELS.request,
                listener,
            );
        };
    },
    reportLanguagesApiResult: (
        requestId: string,
        result: LanguagesApiHostResult,
    ): void => {
        // Results cover server status, lifecycle actions, diagnostics refreshes,
        // tool listings, and UI opens. Pairing the request id keeps overlapping
        // language operations isolated.
        const response: LanguagesApiHostResponse = { requestId, result };
        ipcRenderer.send(LANGUAGES_API_IPC_CHANNELS.result, response);
    },
    reportLanguagesApiEvent: (message: LanguagesApiEventMessage): void => {
        // Diagnostics and log events flow renderer to main so main can scope
        // delivery to listeners registered for this renderer window.
        ipcRenderer.send(LANGUAGES_API_IPC_CHANNELS.event, message);
    },
};
