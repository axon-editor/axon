/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcMain } from "electron";
import { TOAST_API_IPC_CHANNELS } from "@axon/ipc";
import type { ToastOpenMarkdownResult } from "../../shared/toast/extensionApi/toastApi";
import { openToastMarkdown } from "./markdown/openToastMarkdown";

export const registerToastHandlers = () => {
    ipcMain.handle(
        TOAST_API_IPC_CHANNELS.openMarkdown,
        (event, rawRequest: unknown): Promise<ToastOpenMarkdownResult> =>
            // The preview tab belongs to the window that activated the toast
            // action, so the sender id routes the fetched document there only.
            openToastMarkdown(event.sender.id, rawRequest),
    );
};
