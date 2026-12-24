/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { afterEach, describe, expect, it, vi } from "vitest";
import type { TerminalSessionInfo } from "@axon/terminal-api";
import type { TerminalApiHostRequest } from "../../../../shared/terminal/terminalApi";
import { createTerminalHost } from "./terminalHost";

const RENDERER_ID = 21;
const OTHER_RENDERER_ID = 22;
const EXTENSION_ID = "axon.test.terminal";
const OTHER_EXTENSION_ID = "axon.other.terminal";
const SESSION: TerminalSessionInfo = {
    id: "terminal-session-1",
    title: "Node",
    cwd: "/workspace",
    profileId: "node",
};

afterEach(() => {
    vi.useRealTimers();
});

describe("TerminalHost", () => {
    it("resolves a registered profile and sends merged launch options", async () => {
        const requests: TerminalApiHostRequest[] = [];
        const host = createTerminalHost({
            sendToRenderer: (rendererId, request) => {
                expect(rendererId).toBe(RENDERER_ID);
                requests.push(request);
                return true;
            },
        });
        host.registerProfile(EXTENSION_ID, "node", {
            createProfile: async () => ({
                title: "Node",
                command: "node",
                args: ["--interactive"],
                env: { NODE_ENV: "development", SHARED: "profile" },
            }),
        });

        const pending = host.createSession(EXTENSION_ID, RENDERER_ID, {
            profileId: "node",
            cwd: "packages/app",
            env: { SHARED: "request", EXTRA: "1" },
        });
        if (requests.length === 0) {
            // The provider resolves asynchronously, so wait one microtask before
            // inspecting the request that the host sends to the renderer.
            await Promise.resolve();
            await Promise.resolve();
        }
        const request = requests[requests.length - 1];
        expect(request).toMatchObject({
            operation: "createSession",
            payload: {
                extensionId: EXTENSION_ID,
                cwd: "packages/app",
                profileId: "node",
                title: "Node",
                launch: {
                    command: "node",
                    args: ["--interactive"],
                    env: {
                        NODE_ENV: "development",
                        SHARED: "request",
                        EXTRA: "1",
                    },
                },
            },
        });
        if (!request) throw new Error("Expected a terminal create request.");
        host.handleResult(RENDERER_ID, {
            requestId: request.requestId,
            result: { ok: true, message: "Created.", session: SESSION },
        });

        await expect(pending).resolves.toEqual({
            ok: true,
            message: "Created.",
            session: SESSION,
        });
    });

    it("rejects unknown profiles and invalid launch input before sending", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createTerminalHost({ sendToRenderer });

        await expect(
            host.createSession(EXTENSION_ID, RENDERER_ID, {
                profileId: "missing",
            }),
        ).resolves.toEqual({
            ok: false,
            message: 'Terminal profile "missing" is not registered.',
        });
        host.registerProfile(EXTENSION_ID, "bad", {
            createProfile: () => ({ command: "" }),
        });
        await expect(
            host.createSession(EXTENSION_ID, RENDERER_ID, { profileId: "bad" }),
        ).resolves.toEqual({
            ok: false,
            message: "Terminal profile must include a command.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("routes input, resize, and kill only for owned sessions", async () => {
        const requests: TerminalApiHostRequest[] = [];
        const host = createTerminalHost({
            sendToRenderer: (_rendererId, request) => {
                requests.push(request);
                queueMicrotask(() => {
                    host.handleResult(RENDERER_ID, {
                        requestId: request.requestId,
                        result: { ok: true, message: "Done." },
                    });
                });
                return true;
            },
        });
        host.registerProfile(EXTENSION_ID, "node", {
            createProfile: () => ({ command: "node" }),
        });
        const created = host.createSession(EXTENSION_ID, RENDERER_ID, {
            profileId: "node",
        });
        await Promise.resolve();
        await Promise.resolve();
        const createRequest = requests[0];
        host.handleResult(RENDERER_ID, {
            requestId: createRequest.requestId,
            result: { ok: true, message: "Created.", session: SESSION },
        });
        await created;

        await expect(
            host.sendInput(OTHER_EXTENSION_ID, SESSION.id, "ls\n"),
        ).resolves.toEqual({
            ok: false,
            message: `No terminal session matches ${SESSION.id}.`,
        });
        await expect(
            host.sendInput(EXTENSION_ID, SESSION.id, "ls\n"),
        ).resolves.toEqual({ ok: true, message: "Done." });
        await expect(
            host.resize(EXTENSION_ID, SESSION.id, 120, 40),
        ).resolves.toEqual({ ok: true, message: "Done." });
        await expect(
            host.killSession(EXTENSION_ID, SESSION.id),
        ).resolves.toEqual({
            ok: true,
            message: "Done.",
        });
        await expect(
            host.resize(EXTENSION_ID, SESSION.id, 0, 40),
        ).resolves.toEqual({
            ok: false,
            message: "Terminal cols must be a positive integer.",
        });
        expect(requests.map((request) => request.operation)).toEqual([
            "createSession",
            "sendInput",
            "resize",
            "killSession",
        ]);
    });

    it("lists only sessions owned by the calling extension", async () => {
        const requests: TerminalApiHostRequest[] = [];
        const host = createTerminalHost({
            sendToRenderer: (_rendererId, request) => {
                requests.push(request);
                return true;
            },
        });
        host.registerProfile(EXTENSION_ID, "node", {
            createProfile: () => ({ command: "node" }),
        });
        const createPromise = host.createSession(EXTENSION_ID, RENDERER_ID, {
            profileId: "node",
        });
        await Promise.resolve();
        await Promise.resolve();
        host.handleResult(RENDERER_ID, {
            requestId: requests[0].requestId,
            result: { ok: true, message: "Created.", session: SESSION },
        });
        await createPromise;

        const listPromise = host.listSessions(EXTENSION_ID, RENDERER_ID);
        const listRequest = requests[requests.length - 1];
        if (!listRequest) throw new Error("Expected a list request.");
        host.handleResult(RENDERER_ID, {
            requestId: listRequest.requestId,
            result: {
                ok: true,
                message: "Listed.",
                sessions: [SESSION, { ...SESSION, id: "terminal-other" }],
            },
        });
        await expect(listPromise).resolves.toEqual([SESSION]);

        const otherListPromise = host.listSessions(
            OTHER_EXTENSION_ID,
            RENDERER_ID,
        );
        const otherListRequest = requests[requests.length - 1];
        if (!otherListRequest)
            throw new Error("Expected a second list request.");
        host.handleResult(RENDERER_ID, {
            requestId: otherListRequest.requestId,
            result: {
                ok: true,
                message: "Listed.",
                sessions: [SESSION],
            },
        });
        await expect(otherListPromise).resolves.toEqual([]);
    });

    it("dispatches data and exit events only to the owning extension", async () => {
        const requests: TerminalApiHostRequest[] = [];
        const host = createTerminalHost({
            sendToRenderer: (_rendererId, request) => {
                requests.push(request);
                return true;
            },
        });
        host.registerProfile(EXTENSION_ID, "node", {
            createProfile: () => ({ command: "node" }),
        });
        const dataListener = vi.fn();
        const otherDataListener = vi.fn();
        const exitListener = vi.fn();
        const dataDisposable = host.onData(EXTENSION_ID, dataListener);
        host.onData(OTHER_EXTENSION_ID, otherDataListener);
        host.onExit(EXTENSION_ID, exitListener);

        const createPromise = host.createSession(EXTENSION_ID, RENDERER_ID, {
            profileId: "node",
        });
        await Promise.resolve();
        await Promise.resolve();
        host.handleResult(RENDERER_ID, {
            requestId: requests[0].requestId,
            result: { ok: true, message: "Created.", session: SESSION },
        });
        await createPromise;

        host.handleEvent(RENDERER_ID, {
            event: "data",
            sessionId: SESSION.id,
            data: "hello\n",
        });
        host.handleEvent(OTHER_RENDERER_ID, {
            event: "data",
            sessionId: SESSION.id,
            data: "wrong window\n",
        });
        expect(dataListener).toHaveBeenCalledExactlyOnceWith({
            sessionId: SESSION.id,
            data: "hello\n",
        });
        expect(otherDataListener).not.toHaveBeenCalled();

        host.handleEvent(RENDERER_ID, {
            event: "exit",
            sessionId: SESSION.id,
            exitCode: 0,
        });
        expect(exitListener).toHaveBeenCalledExactlyOnceWith({
            sessionId: SESSION.id,
            exitCode: 0,
        });
        // Ownership is removed after exit, so later events and input are rejected.
        host.handleEvent(RENDERER_ID, {
            event: "data",
            sessionId: SESSION.id,
            data: "late\n",
        });
        expect(dataListener).toHaveBeenCalledTimes(1);
        dataDisposable.dispose();
        host.handleEvent(RENDERER_ID, {
            event: "data",
            sessionId: SESSION.id,
            data: "disposed\n",
        });
        expect(dataListener).toHaveBeenCalledTimes(1);
    });

    it("times out when the renderer never acknowledges a request", async () => {
        vi.useFakeTimers();
        const host = createTerminalHost({ sendToRenderer: () => true });
        const pending = host.createSession(EXTENSION_ID, RENDERER_ID, {});
        await vi.advanceTimersByTimeAsync(5000);
        await expect(pending).resolves.toEqual({
            ok: false,
            message: "The terminal host did not respond in time.",
            session: undefined,
        });
    });
});
