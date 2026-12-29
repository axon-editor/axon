/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { BrowserWindow, ipcMain } from "electron";
import type { DapLaunchRequest } from "../../../shared/editor/debugging/dap";
import { isDebuggerAdapterId } from "./manager";
import type { DapSessionManager } from "./manager";

export function registerDapHandlers(manager: DapSessionManager) {
    const boundRenderers = new Set<number>();
    const bindRendererLifecycle = (sender: Electron.WebContents) => {
        if (boundRenderers.has(sender.id)) return;
        boundRenderers.add(sender.id);
        sender.once("destroyed", () => {
            boundRenderers.delete(sender.id);
            manager.stopAll(sender.id);
        });
    };
    ipcMain.handle(
        "debugger:start",
        async (event, request: DapLaunchRequest) => {
            // Adapter IDs are validated before they reach the process launcher because
            // renderer input is not a trusted command-selection boundary.
            if (!isDebuggerAdapterId(request.adapterId))
                throw new Error("Unsupported debugger adapter.");
            bindRendererLifecycle(event.sender);
            return manager.start(
                request,
                BrowserWindow.fromWebContents(event.sender),
                event.sender.id,
            );
        },
    );
    ipcMain.handle(
        "debugger:request",
        (
            event,
            sessionId: string,
            command: string,
            argumentsValue?: Record<string, unknown>,
        ) =>
            manager.request(
                sessionId,
                command,
                argumentsValue,
                event.sender.id,
            ),
    );
    ipcMain.handle(
        "debugger:selectFrame",
        (event, sessionId: string, frameId: number) =>
            manager.selectFrame(sessionId, frameId, event.sender.id),
    );
    ipcMain.handle("debugger:stop", (event, sessionId: string) =>
        manager.stop(sessionId, event.sender.id),
    );
    ipcMain.handle("debugger:snapshot", (event, sessionId: string) =>
        manager.getSnapshot(sessionId, event.sender.id),
    );
}
