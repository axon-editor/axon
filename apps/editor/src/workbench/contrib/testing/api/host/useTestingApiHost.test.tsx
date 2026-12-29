/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import type {
    TestDiscoveryResult,
    TestFinishedEvent,
    TestProvider,
    TestOutputEvent,
} from "@axon/testing-api";
import type {
    TestingApiHostRequest,
    TestingApiHostResult,
} from "@axon-editor/shared/testing/extensionApi/testingApi";
import { useTestingApiHost } from "./useTestingApiHost";

const reactTestEnvironment = globalThis as typeof globalThis & {
    IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const ROOTS = [{ path: "/workspace" }];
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

interface HarnessProps {
    folderPath?: string | null;
    setTestExplorerOpen?: (open: boolean) => void;
    workspaceTrusted?: boolean;
}

const Harness = ({
    folderPath = "/workspace",
    setTestExplorerOpen = () => undefined,
    workspaceTrusted = true,
}: HarnessProps) => {
    useTestingApiHost({
        folderPath,
        setTestExplorerOpen,
        workspaceRoots: ROOTS,
        workspaceTrusted,
    });
    return null;
};

describe("useTestingApiHost", () => {
    let container: HTMLDivElement;
    let root: Root;
    let listener: ((request: TestingApiHostRequest) => void) | null;
    let outputListener: ((event: TestOutputEvent) => void) | null;
    let finishedListener: ((event: TestFinishedEvent) => void) | null;
    let reportResult: ReturnType<typeof vi.fn>;
    let reportEvent: ReturnType<typeof vi.fn>;
    let discoverTests: ReturnType<typeof vi.fn>;
    let runTests: ReturnType<typeof vi.fn>;
    let stopTests: ReturnType<typeof vi.fn>;
    let originalAxon: unknown;

    beforeAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    });

    afterAll(() => {
        reactTestEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    });

    beforeEach(() => {
        originalAxon = window.axon;
        listener = null;
        outputListener = null;
        finishedListener = null;
        reportResult = vi.fn();
        reportEvent = vi.fn();
        discoverTests = vi.fn(async () => DISCOVERY);
        runTests = vi.fn(async () => ({
            ok: true,
            message: "Started test.",
            runId: "run-1",
            provider: PROVIDER,
            label: "test",
            targetId: null,
        }));
        stopTests = vi.fn(async (runId?: string) => ({
            ok: true,
            message: runId ? "Stopped 1 active test run." : "Stopped tests.",
            stopped: runId ? 1 : 2,
        }));
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: {
                onTestingApiRequest: (
                    callback: (request: TestingApiHostRequest) => void,
                ) => {
                    listener = callback;
                    return () => {
                        listener = null;
                    };
                },
                reportTestingApiResult: reportResult,
                reportTestingApiEvent: reportEvent,
                onTestOutput: (callback: (event: TestOutputEvent) => void) => {
                    outputListener = callback;
                    return () => {
                        outputListener = null;
                    };
                },
                onTestFinished: (
                    callback: (event: TestFinishedEvent) => void,
                ) => {
                    finishedListener = callback;
                    return () => {
                        finishedListener = null;
                    };
                },
                discoverTests,
                runTests,
                stopTests,
            },
        });
        container = document.createElement("div");
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => root.unmount());
        container.remove();
        Object.defineProperty(window, "axon", {
            configurable: true,
            value: originalAxon,
        });
    });

    const sendRequest = async (request: TestingApiHostRequest) => {
        if (!listener) throw new Error("Expected a testing API listener.");
        await act(async () => {
            listener?.(request);
            await new Promise((resolve) => window.setTimeout(resolve, 0));
        });
        return reportResult.mock.calls.at(-1)?.[1] as
            | TestingApiHostResult
            | undefined;
    };

    it("discovers and runs tests through the preload testing bridge", async () => {
        const setTestExplorerOpen = vi.fn();
        act(() =>
            root.render(
                <Harness setTestExplorerOpen={setTestExplorerOpen} />,
            ),
        );

        await sendRequest({
            requestId: "discover-1",
            operation: "discover",
            request: {},
        });
        expect(discoverTests).toHaveBeenCalledWith("/workspace");
        expect(reportResult).toHaveBeenLastCalledWith("discover-1", {
            ok: true,
            message: "Discovered workspace tests.",
            discovery: DISCOVERY,
        });

        await sendRequest({
            requestId: "run-1",
            operation: "run",
            request: { providerId: PROVIDER.id, targetId: null },
        });
        expect(setTestExplorerOpen).toHaveBeenCalledWith(true);
        expect(runTests).toHaveBeenCalledWith(
            "/workspace",
            PROVIDER.id,
            null,
        );
        expect(reportResult).toHaveBeenLastCalledWith("run-1", {
            ok: true,
            message: "Started test.",
            run: {
                runId: "run-1",
                provider: PROVIDER,
                label: "test",
                targetId: null,
            },
        });
    });

    it("stops one run, stops all, and opens Test Explorer", async () => {
        const setTestExplorerOpen = vi.fn();
        act(() =>
            root.render(
                <Harness setTestExplorerOpen={setTestExplorerOpen} />,
            ),
        );

        await sendRequest({
            requestId: "stop-1",
            operation: "stop",
            request: { runId: "run-1" },
        });
        expect(stopTests).toHaveBeenCalledWith("run-1");
        expect(reportResult).toHaveBeenLastCalledWith("stop-1", {
            ok: true,
            message: "Stopped 1 active test run.",
            stopped: 1,
        });

        await sendRequest({
            requestId: "stop-all",
            operation: "stop",
            request: {},
        });
        expect(stopTests).toHaveBeenLastCalledWith(undefined);
        expect(reportResult).toHaveBeenLastCalledWith("stop-all", {
            ok: true,
            message: "Stopped tests.",
            stopped: 2,
        });

        await sendRequest({
            requestId: "open-1",
            operation: "openTestExplorer",
        });
        expect(setTestExplorerOpen).toHaveBeenLastCalledWith(true);
        expect(reportResult).toHaveBeenLastCalledWith("open-1", {
            ok: true,
            message: "Opened Test Explorer.",
        });
    });

    it("forwards test output and finish events", () => {
        act(() => root.render(<Harness />));
        const output: TestOutputEvent = {
            runId: "run-1",
            providerId: PROVIDER.id,
            label: "test",
            rootPath: "/workspace",
            stream: "stdout",
            line: "ok",
        };
        const finished: TestFinishedEvent = {
            runId: "run-1",
            providerId: PROVIDER.id,
            label: "test",
            rootPath: "/workspace",
            exitCode: 0,
            signal: null,
            durationMs: 10,
            status: "passed",
        };
        outputListener?.(output);
        finishedListener?.(finished);
        expect(reportEvent).toHaveBeenNthCalledWith(1, {
            event: "test-output",
            payload: output,
        });
        expect(reportEvent).toHaveBeenNthCalledWith(2, {
            event: "test-finished",
            payload: finished,
        });
    });

    it("rejects untrusted workspaces and invalid roots", async () => {
        act(() => root.render(<Harness workspaceTrusted={false} />));
        await sendRequest({
            requestId: "untrusted-1",
            operation: "discover",
            request: {},
        });
        expect(reportResult).toHaveBeenLastCalledWith("untrusted-1", {
            ok: false,
            message: "Testing is disabled until this workspace is trusted.",
        });

        act(() => root.render(<Harness />));
        await sendRequest({
            requestId: "outside-1",
            operation: "discover",
            request: { rootPath: "/outside" },
        });
        expect(reportResult).toHaveBeenLastCalledWith("outside-1", {
            ok: false,
            message: "The requested root is not an open workspace root.",
        });
    });
});
