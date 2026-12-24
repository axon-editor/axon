/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcRenderer } from "electron";
import { EXTENSION_IPC_CHANNELS } from "@axon/ipc";
import type {
    ExtensionPreviewOpenEvent,
    ExtensionPreviewOpenResultMessage,
    PreviewOpenResult,
} from "../../shared/extensions/preview";

export const extensionPreviewBridge = {
    onExtensionPreviewOpen: (
        callback: (event: ExtensionPreviewOpenEvent) => void,
    ) => {
        const listener = (
            _event: Electron.IpcRendererEvent,
            event: ExtensionPreviewOpenEvent,
        ) => {
            // The main process waits for a result on this request id, so the callback
            // must receive the full envelope rather than only the preview request.
            callback(event);
        };
        ipcRenderer.on(EXTENSION_IPC_CHANNELS.previewOpen, listener);
        return () =>
            ipcRenderer.removeListener(
                EXTENSION_IPC_CHANNELS.previewOpen,
                listener,
            );
    },
    reportExtensionPreviewOpenResult: (
        requestId: string,
        result: PreviewOpenResult,
    ): void => {
        // Preview opens resolve in main only after this acknowledgement. Sending
        // through the shared channel keeps the request/result pairing explicit.
        const message: ExtensionPreviewOpenResultMessage = {
            requestId,
            result,
        };
        ipcRenderer.send(EXTENSION_IPC_CHANNELS.previewOpenResult, message);
    },
};
