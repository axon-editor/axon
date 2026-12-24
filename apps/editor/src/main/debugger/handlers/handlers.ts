/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { ipcMain } from "electron";
import type { DebuggerAdapterId } from "../../../shared/editor/debugging/debugger";
import type { DebuggerAdapterManager } from "../setup/manager";

export function registerDebuggerHandlers(manager: DebuggerAdapterManager) {
    ipcMain.handle("debugger:listAdapters", () => manager.listStatuses());
    ipcMain.handle("debugger:installAdapter", (_event, id: DebuggerAdapterId) =>
        manager.install(id),
    );
}
