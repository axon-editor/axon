/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    TestDiscoveryResult,
    TestFinishedEvent,
    TestOutputEvent,
    TestProvider,
} from "@axon/testing-api";
import type {
    TestingApiHostRequest,
    TestingApiHostResult,
} from "../../../../shared/testing/extensionApi/testingApi";
import { createTestingHost } from "./testingHost";

const RENDERER_ID = 81;
const OTHER_RENDERER_ID = 82;
const EXTENSION_ID = "axon.test.testing";
const OTHER_EXTENSION_ID = "axon.other.testing";
const PROVIDER: TestProvider = {
    id: "npm:test:/workspace",
    kind: "npm",
    label: "npm run test",
    detail: "node --test",
    rootPath: "/workspace",
    scriptName: "test",
};
const DISCOVERY: TestDiscoveryResult = {
    ok: true,
    message: "Found 1 test provider.",
    providers: [PROVIDER],
    items: [
        {
            id: PROVIDER.id,
            providerId: PROVIDER.id,
            label: "test",
            detail: "node --test",
            path: null,
            kind: "script",
        },
    ],
};

const resultFor = (request: TestingApiHostRequest): TestingApiHostResult => {
    if (request.operation === "discover") {
        return {
            ok: true,
            message: "Discovered tests.",
            discovery: DISCOVERY,
        };
    }
    if (request.operation === "run") {
        return {
            ok: true,
            message: "Started tests.",
            run: {
                runId: "run-1",
                provider: PROVIDER,
                label: "test",
                targetId: null,
            },
        };
    }
    if (request.operation === "stop") {
        return { ok: true, message: "Stopped tests.", stopped: 1 };
    }
    return { ok: true, message: "Opened Test Explorer." };
};

const createRespondingHost = () => {
    const requests: TestingApiHostRequest[] = [];
    const host = createTestingHost({
        sendToRenderer: (rendererId, request) => {
            expect(rendererId).toBe(RENDERER_ID);
            requests.push(request);
            queueMicrotask(() => {
                host.handleResult(rendererId, {
                    requestId: request.requestId,
                    result: resultFor(request),
                });
            });
            return true;
        },
    });
    return { host, requests };
};

describe("TestingHost", () => {
    it("routes discovery, run, stop, and Test Explorer opens", async () => {
        const { host, requests } = createRespondingHost();

        await expect(host.discover(RENDERER_ID, {})).resolves.toEqual(DISCOVERY);
        await expect(
            host.run(RENDERER_ID, {
                providerId: PROVIDER.id,
                targetId: null,
            }),
        ).resolves.toEqual({
            ok: true,
            message: "Started tests.",
            runId: "run-1",
            provider: PROVIDER,
            label: "test",
            targetId: null,
        });
        await expect(
            host.stop(RENDERER_ID, { runId: "run-1" }),
        ).resolves.toEqual({
            ok: true,
            message: "Stopped tests.",
            stopped: 1,
        });
        await expect(host.stop(RENDERER_ID, {})).resolves.toEqual({
            ok: true,
            message: "Stopped tests.",
            stopped: 1,
        });
        await expect(host.openTestExplorer(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened Test Explorer.",
        });

        expect(requests.map((request) => request.operation)).toEqual([
            "discover",
            "run",
            "stop",
            "stop",
            "openTestExplorer",
        ]);
        expect(requests[1]).toMatchObject({
            operation: "run",
            request: { providerId: PROVIDER.id, targetId: null },
        });
        expect(requests[2]).toMatchObject({
            operation: "stop",
            request: { runId: "run-1" },
        });
    });

    it("rejects malformed requests before sending them", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createTestingHost({ sendToRenderer });

        await expect(
            host.discover(RENDERER_ID, { rootPath: "" }),
        ).resolves.toEqual({
            ok: false,
            message: "Testing root path must be a non-empty string.",
            providers: [],
            items: [],
        });
        await expect(host.run(RENDERER_ID, {})).resolves.toEqual({
            ok: false,
            message: "Test provider id is required.",
            runId: null,
            provider: null,
        });
        await expect(
            host.run(RENDERER_ID, {
                providerId: PROVIDER.id,
                targetId: "",
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Test target id must be a non-empty string or null.",
            runId: null,
            provider: null,
        });
        await expect(
            host.stop(RENDERER_ID, { runId: "  " }),
        ).resolves.toEqual({
            ok: false,
            message: "Test run id cannot be empty.",
            stopped: 0,
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns failure results without a renderer", async () => {
        const host = createTestingHost({ sendToRenderer: () => false });
        await expect(host.discover(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for testing.",
            providers: [],
            items: [],
        });
        await expect(
            host.run(RENDERER_ID, { providerId: PROVIDER.id }),
        ).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for testing.",
            runId: null,
            provider: null,
        });
        await expect(host.stop(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for testing.",
            stopped: 0,
        });
        await expect(host.openTestExplorer(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for testing.",
        });
    });

    it("scopes output and finish events by renderer and cleans up listeners", () => {
        const host = createTestingHost({ sendToRenderer: () => true });
        const output = vi.fn();
        const finished = vi.fn();
        const otherOutput = vi.fn();
        const nullOutput = vi.fn();
        const firstOutput = host.onOutput(EXTENSION_ID, RENDERER_ID, output);
        host.onFinished(EXTENSION_ID, RENDERER_ID, finished);
        host.onOutput(OTHER_EXTENSION_ID, OTHER_RENDERER_ID, otherOutput);
        host.onOutput(OTHER_EXTENSION_ID, null, nullOutput);

        const outputEvent: TestOutputEvent = {
            runId: "run-1",
            providerId: PROVIDER.id,
            label: "test",
            rootPath: "/workspace",
            stream: "stdout",
            line: "ok",
        };
        const finishedEvent: TestFinishedEvent = {
            runId: "run-1",
            providerId: PROVIDER.id,
            label: "test",
            rootPath: "/workspace",
            exitCode: 0,
            signal: null,
            durationMs: 25,
            status: "passed",
        };
        host.handleEvent(RENDERER_ID, {
            event: "test-output",
            payload: outputEvent,
        });
        host.handleEvent(RENDERER_ID, {
            event: "test-finished",
            payload: finishedEvent,
        });

        expect(output).toHaveBeenCalledWith(outputEvent);
        expect(nullOutput).toHaveBeenCalledWith(outputEvent);
        expect(finished).toHaveBeenCalledWith(finishedEvent);
        expect(otherOutput).not.toHaveBeenCalled();

        firstOutput.dispose();
        host.handleEvent(RENDERER_ID, {
            event: "test-output",
            payload: outputEvent,
        });
        expect(output).toHaveBeenCalledTimes(1);
        expect(nullOutput).toHaveBeenCalledTimes(2);
        host.handleEvent(RENDERER_ID, {
            event: "test-output",
            payload: { ...outputEvent, stream: "invalid" },
        });
        expect(nullOutput).toHaveBeenCalledTimes(2);

        host.releaseExtension(OTHER_EXTENSION_ID);
        host.handleEvent(OTHER_RENDERER_ID, {
            event: "test-output",
            payload: outputEvent,
        });
        expect(otherOutput).not.toHaveBeenCalled();
    });
});
