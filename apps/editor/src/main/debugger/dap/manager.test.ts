/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
    DapClientEvent,
    DapLaunchRequest,
    DapSessionSnapshot,
} from "../../../shared/editor/debugging/dap";

const sessionMock = vi.hoisted(() => ({
    create: vi.fn(),
}));

vi.mock("./session", () => ({
    DapSession: {
        create: sessionMock.create,
    },
}));

import { DapSessionManager } from "./manager";

interface FakeSession {
    snapshot: DapSessionSnapshot;
    close: ReturnType<typeof vi.fn>;
    request: ReturnType<typeof vi.fn>;
    selectFrame: ReturnType<typeof vi.fn>;
    emit: (event: DapClientEvent) => void;
}

const REQUEST: DapLaunchRequest = {
    adapterId: "node",
    program: "/workspace/index.ts",
    cwd: "/workspace",
    args: [],
};

const createFakeSession = (
    sessionId: string,
    publish: (event: DapClientEvent) => void,
): FakeSession => {
    const snapshot: DapSessionSnapshot = {
        sessionId,
        adapterId: "node",
        state: "running",
        threads: [],
        stackFrames: [],
        variables: [],
        breakpoints: [],
        currentThreadId: null,
        currentFrameId: null,
        console: [],
        error: null,
    };
    return {
        snapshot,
        close: vi.fn(),
        request: vi.fn(async () => ({ success: true })),
        selectFrame: vi.fn(async () => snapshot),
        emit: publish,
    };
};

describe("DapSessionManager ownership", () => {
    let sendToRenderer: ReturnType<
        typeof vi.fn<(channel: string, payload: unknown) => void>
    >;
    let manager: DapSessionManager;
    let sessions: FakeSession[];

    beforeEach(() => {
        sendToRenderer =
            vi.fn<(channel: string, payload: unknown) => void>();
        manager = new DapSessionManager(sendToRenderer);
        sessions = [];
        sessionMock.create.mockReset();
        sessionMock.create.mockImplementation(
            async (_request: DapLaunchRequest, publish: (event: DapClientEvent) => void) => {
                const session = createFakeSession(
                    `session-${sessions.length + 1}`,
                    publish,
                );
                sessions.push(session);
                return session;
            },
        );
    });

    it("scopes snapshots, requests, frames, and stops to the owner", async () => {
        const snapshot = await manager.start(REQUEST, null, 1);
        const session = sessions[0];

        expect(manager.getSnapshot(snapshot.sessionId, 2)).toBeNull();
        expect(manager.getSnapshot(snapshot.sessionId, 1)).toBe(snapshot);
        expect(() =>
            manager.request(snapshot.sessionId, "threads", undefined, 2),
        ).toThrow("The debugger session is no longer active.");
        await expect(
            manager.request(snapshot.sessionId, "threads", undefined, 1),
        ).resolves.toEqual({ success: true });
        expect(() =>
            manager.selectFrame(snapshot.sessionId, 1, 2),
        ).toThrow("The debugger session is no longer active.");
        await expect(
            manager.selectFrame(snapshot.sessionId, 1, 1),
        ).resolves.toBe(snapshot);
        expect(manager.stop(snapshot.sessionId, 2)).toBe(false);
        expect(session.close).not.toHaveBeenCalled();
        expect(manager.stop(snapshot.sessionId, 1)).toBe(true);
        expect(session.close).toHaveBeenCalledTimes(1);
        expect(manager.stop(snapshot.sessionId, 1)).toBe(false);
    });

    it("stops only the destroyed renderer's sessions and clears closed state", async () => {
        const first = await manager.start(REQUEST, null, 1);
        const second = await manager.start(REQUEST, null, 2);

        manager.stopAll(1);
        expect(sessions[0].close).toHaveBeenCalledTimes(1);
        expect(sessions[1].close).not.toHaveBeenCalled();
        expect(manager.getSnapshot(first.sessionId)).toBeNull();
        expect(manager.getSnapshot(second.sessionId)).toBe(second);

        const event: DapClientEvent = {
            type: "closed",
            sessionId: second.sessionId,
        };
        sessions[1].emit(event);
        expect(sendToRenderer).toHaveBeenCalledWith("debugger:event", event);
        expect(manager.getSnapshot(second.sessionId)).toBeNull();
        expect(manager.stop(second.sessionId)).toBe(false);
    });
});
