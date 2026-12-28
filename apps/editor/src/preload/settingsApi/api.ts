/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { SETTINGS_API_IPC_CHANNELS } from "@axon/ipc";
import type {
    SettingsApiEventMessage,
    SettingsApiHostRequest,
    SettingsApiHostResponse,
    SettingsApiHostResult,
} from "../../shared/core/extensionApi/settingsApi";

export const settingsApiBridge = {
    onSettingsApiRequest: (
        callback: (request: SettingsApiHostRequest) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            request: SettingsApiHostRequest,
        ) => {
            // Main holds the extension promise open until this request id is
            // acknowledged, so the full envelope reaches the settings host hook.
            callback(request);
        };
        ipcRenderer.on(SETTINGS_API_IPC_CHANNELS.request, listener);
        return () => {
            ipcRenderer.removeListener(SETTINGS_API_IPC_CHANNELS.request, listener);
        };
    },
    reportSettingsApiResult: (
        requestId: string,
        result: SettingsApiHostResult,
    ): void => {
        // Results cover reads, defaults, saved updates, previews, and open calls.
        // Pairing the request id keeps overlapping settings operations isolated.
        const response: SettingsApiHostResponse = { requestId, result };
        ipcRenderer.send(SETTINGS_API_IPC_CHANNELS.result, response);
    },
    reportSettingsApiEvent: (message: SettingsApiEventMessage): void => {
        // Saved settings changes flow renderer to main so main can scope delivery
        // to extension listeners registered for this renderer window.
        ipcRenderer.send(SETTINGS_API_IPC_CHANNELS.event, message);
    },
};
