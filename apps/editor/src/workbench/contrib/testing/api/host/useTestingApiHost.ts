/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type {
    TestingApiHostRequest,
    TestingApiHostResult,
} from "@axon-editor/shared/testing/extensionApi/testingApi";
import {
    resolveTestingRoot,
    type TestingWorkspaceRoot,
} from "../model/testingApiModel";

interface UseTestingApiHostOptions {
    folderPath: string | null;
    setTestExplorerOpen: (open: boolean) => void;
    workspaceRoots: TestingWorkspaceRoot[];
    workspaceTrusted: boolean;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatTestingError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

export const useTestingApiHost = ({
    folderPath,
    setTestExplorerOpen,
    workspaceRoots,
    workspaceTrusted,
}: UseTestingApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: TestingApiHostRequest) => {
            const respond = (result: TestingApiHostResult) => {
                // Main holds the extension promise open until this request id is
                // acknowledged, so every branch must report a result explicitly.
                window.axon.reportTestingApiResult(request.requestId, result);
            };
            const fail = (message: string) => respond({ ok: false, message });

            if (!folderPath) {
                fail("Open a workspace before using testing.");
                return;
            }
            if (!workspaceTrusted) {
                fail("Testing is disabled until this workspace is trusted.");
                return;
            }

            if (request.operation === "discover") {
                const resolved = resolveTestingRoot(
                    request.request.rootPath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolved.ok) {
                    fail(resolved.message);
                    return;
                }
                try {
                    const discovery = await window.axon.discoverTests(
                        resolved.path,
                    );
                    respond({
                        ok: true,
                        message: "Discovered workspace tests.",
                        discovery,
                    });
                } catch (error) {
                    fail(
                        formatTestingError(error, "Failed to discover tests."),
                    );
                }
                return;
            }

            if (request.operation === "run") {
                const resolved = resolveTestingRoot(
                    request.request.rootPath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolved.ok) {
                    fail(resolved.message);
                    return;
                }
                try {
                    // Opening the explorer matches the normal Run Test path so
                    // extension-started runs surface their live output.
                    setTestExplorerOpen(true);
                    const result = await window.axon.runTests(
                        resolved.path,
                        request.request.providerId,
                        request.request.targetId ?? null,
                    );
                    respond({
                        ok: result.ok,
                        message: result.message,
                        run: {
                            runId: result.runId,
                            provider: result.provider,
                            label: result.label,
                            targetId: result.targetId,
                        },
                    });
                } catch (error) {
                    fail(formatTestingError(error, "Failed to run tests."));
                }
                return;
            }

            if (request.operation === "stop") {
                try {
                    const result = await window.axon.stopTests(
                        request.request.runId,
                    );
                    respond({
                        ok: result.ok,
                        message: result.message,
                        stopped: result.stopped,
                    });
                } catch (error) {
                    fail(formatTestingError(error, "Failed to stop tests."));
                }
                return;
            }

            setTestExplorerOpen(true);
            respond({
                ok: true,
                message: "Opened Test Explorer.",
            });
        },
        [folderPath, setTestExplorerOpen, workspaceRoots, workspaceTrusted],
    );

    useEffect(() => {
        const cleanup = window.axon.onTestingApiRequest((request) => {
            // Keep the IPC listener synchronous while discovery, run, and stop
            // operations report their acknowledgement later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);

    useEffect(() => {
        const cleanupOutput = window.axon.onTestOutput((event) => {
            window.axon.reportTestingApiEvent({
                event: "test-output",
                payload: event,
            });
        });
        const cleanupFinished = window.axon.onTestFinished((event) => {
            window.axon.reportTestingApiEvent({
                event: "test-finished",
                payload: event,
            });
        });
        return () => {
            cleanupOutput();
            cleanupFinished();
        };
    }, []);
};
