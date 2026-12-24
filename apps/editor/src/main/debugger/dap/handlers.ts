/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { BrowserWindow, ipcMain } from "electron";
import type { DapLaunchRequest } from "../../../shared/editor/debugging/dap";
import { isDebuggerAdapterId } from "./manager";
import type { DapSessionManager } from "./manager";

export function registerDapHandlers(manager: DapSessionManager) {
    ipcMain.handle(
        "debugger:start",
        async (event, request: DapLaunchRequest) => {
            // Adapter IDs are validated before they reach the process launcher because
            // renderer input is not a trusted command-selection boundary.
            if (!isDebuggerAdapterId(request.adapterId))
                throw new Error("Unsupported debugger adapter.");
            return manager.start(
                request,
                BrowserWindow.fromWebContents(event.sender),
            );
        },
    );
    ipcMain.handle(
        "debugger:request",
        (
            _event,
            sessionId: string,
            command: string,
            argumentsValue?: Record<string, unknown>,
        ) => manager.request(sessionId, command, argumentsValue),
    );
    ipcMain.handle(
        "debugger:selectFrame",
        (_event, sessionId: string, frameId: number) =>
            manager.selectFrame(sessionId, frameId),
    );
    ipcMain.handle("debugger:stop", (_event, sessionId: string) =>
        manager.stop(sessionId),
    );
    ipcMain.handle("debugger:snapshot", (_event, sessionId: string) =>
        manager.getSnapshot(sessionId),
    );
}
