/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { BrowserWindow } from "electron";
import type { DebuggerAdapterId } from "../../../shared/editor/debugging/debugger";
import type {
    DapClientEvent,
    DapLaunchRequest,
    DapSessionSnapshot,
} from "../../../shared/editor/debugging/dap";
import { DapSession } from "./session";

export class DapSessionManager {
    private readonly sessions = new Map<string, DapSession>();

    constructor(
        private readonly sendToRenderer: (
            channel: string,
            payload: unknown,
        ) => void,
    ) {}

    async start(request: DapLaunchRequest, window: BrowserWindow | null) {
        const session = await DapSession.create(request, (event) => {
            this.publish(window, event);
            if (event.type === "closed") this.sessions.delete(event.sessionId);
        });
        this.sessions.set(session.snapshot.sessionId, session);
        return session.snapshot;
    }

    getSnapshot(sessionId: string): DapSessionSnapshot | null {
        return this.sessions.get(sessionId)?.snapshot ?? null;
    }

    request(
        sessionId: string,
        command: string,
        argumentsValue?: Record<string, unknown>,
    ) {
        const session = this.sessions.get(sessionId);
        if (!session)
            throw new Error("The debugger session is no longer active.");
        return session.request(command, argumentsValue);
    }

    selectFrame(sessionId: string, frameId: number) {
        const session = this.sessions.get(sessionId);
        if (!session)
            throw new Error("The debugger session is no longer active.");
        return session.selectFrame(frameId);
    }

    stop(sessionId: string) {
        const session = this.sessions.get(sessionId);
        if (!session) return false;
        session.close();
        this.sessions.delete(sessionId);
        return true;
    }

    stopAll() {
        // Session shutdown is centralized here so window teardown cannot leave
        // adapter processes alive after the renderer that owns them has gone away.
        for (const session of this.sessions.values()) session.close();
        this.sessions.clear();
    }

    private publish(window: BrowserWindow | null, event: DapClientEvent) {
        // Prefer the originating window for isolation, then fall back to the shared
        // broadcaster for events from a session whose window has already closed.
        if (window && !window.isDestroyed()) {
            window.webContents.send("debugger:event", event);
            return;
        }
        this.sendToRenderer("debugger:event", event);
    }
}

export function isDebuggerAdapterId(
    value: unknown,
): value is DebuggerAdapterId {
    return (
        value === "node" ||
        value === "go" ||
        value === "python" ||
        value === "cpp" ||
        value === "rust"
    );
}
