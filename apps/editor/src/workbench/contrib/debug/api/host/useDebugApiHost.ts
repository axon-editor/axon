/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type {
    DebugApiHostRequest,
    DebugApiHostResult,
} from "@axon-editor/shared/debug/extensionApi/debugApi";
import {
    resolveDebugPath,
    resolveDebugRoot,
    type DebugWorkspaceRoot,
} from "../model/debugApiModel";

interface UseDebugApiHostOptions {
    folderPath: string | null;
    setDebuggerOpen: (open: boolean) => void;
    workspaceRoots: DebugWorkspaceRoot[];
    workspaceTrusted: boolean;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatDebugError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const useDebugApiHost = ({
    folderPath,
    setDebuggerOpen,
    workspaceRoots,
    workspaceTrusted,
}: UseDebugApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: DebugApiHostRequest) => {
            const respond = (result: DebugApiHostResult) => {
                // Main holds the extension promise open until this request id is
                // acknowledged, so every branch must report a result explicitly.
                window.axon.reportDebugApiResult(request.requestId, result);
            };
            const fail = (message: string) => respond({ ok: false, message });

            if (!folderPath) {
                fail("Open a workspace before using the debugger.");
                return;
            }
            if (!workspaceTrusted) {
                fail("The debugger is disabled until this workspace is trusted.");
                return;
            }

            if (request.operation === "listAdapters") {
                try {
                    const adapters = await window.axon.listDebuggerAdapters();
                    respond({
                        ok: true,
                        message: "Listed debugger adapters.",
                        adapters,
                    });
                } catch (error) {
                    fail(
                        formatDebugError(
                            error,
                            "Failed to list debugger adapters.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "start") {
                const resolvedRoot = resolveDebugRoot(
                    request.request.rootPath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolvedRoot.ok) {
                    fail(resolvedRoot.message);
                    return;
                }
                const program = resolveDebugPath(
                    request.request.program,
                    resolvedRoot.path,
                    "Debug program",
                );
                if (!program.ok) {
                    fail(program.message);
                    return;
                }
                const cwd = resolveDebugPath(
                    request.request.cwd,
                    resolvedRoot.path,
                    "Debug cwd",
                );
                if (!cwd.ok) {
                    fail(cwd.message);
                    return;
                }
                const breakpoints = [];
                for (const breakpoint of request.request.breakpoints ?? []) {
                    const filePath = resolveDebugPath(
                        breakpoint.filePath,
                        resolvedRoot.path,
                        "Debug breakpoint path",
                    );
                    if (!filePath.ok) {
                        fail(filePath.message);
                        return;
                    }
                    breakpoints.push({
                        ...breakpoint,
                        filePath: filePath.path,
                    });
                }
                try {
                    // Opening the modal matches the normal Run and Debug path so
                    // extension-started sessions surface their live state.
                    setDebuggerOpen(true);
                    const snapshot = await window.axon.startDebuggerSession({
                        adapterId: request.request.adapterId,
                        program: program.path,
                        cwd: cwd.path,
                        args: request.request.args,
                        mode: request.request.mode,
                        buildFlags: request.request.buildFlags,
                        env: request.request.env,
                        stopOnEntry: request.request.stopOnEntry,
                        breakpoints,
                    });
                    respond({
                        ok: true,
                        message: `Started ${request.request.adapterId} debug session.`,
                        snapshot,
                    });
                } catch (error) {
                    fail(
                        formatDebugError(error, "Failed to start debug session."),
                    );
                }
                return;
            }

            if (request.operation === "request") {
                try {
                    const response = await window.axon.requestDebugger(
                        request.request.sessionId,
                        request.request.command,
                        request.request.arguments,
                    );
                    if (!isRecord(response) || typeof response.success !== "boolean") {
                        fail("Debugger returned an invalid response.");
                        return;
                    }
                    const message =
                        typeof response.message === "string"
                            ? response.message
                            : response.success
                              ? "Debugger request completed."
                              : "Debugger request failed.";
                    if (!response.success) {
                        fail(message);
                        return;
                    }
                    const body = isRecord(response.body)
                        ? { ...response.body }
                        : undefined;
                    respond({
                        ok: true,
                        message,
                        ...(body === undefined ? {} : { body }),
                    });
                } catch (error) {
                    fail(
                        formatDebugError(error, "Debugger request failed."),
                    );
                }
                return;
            }

            if (request.operation === "stop") {
                try {
                    const stopped = await window.axon.stopDebuggerSession(
                        request.request.sessionId,
                    );
                    respond({
                        ok: stopped,
                        message: stopped
                            ? "Stopped debug session."
                            : "No active debug session matches that id.",
                    });
                } catch (error) {
                    fail(
                        formatDebugError(error, "Failed to stop debug session."),
                    );
                }
                return;
            }

            setDebuggerOpen(true);
            respond({
                ok: true,
                message: "Opened debugger.",
            });
        },
        [folderPath, setDebuggerOpen, workspaceRoots, workspaceTrusted],
    );

    useEffect(() => {
        const cleanup = window.axon.onDebugApiRequest((request) => {
            // Keep the IPC listener synchronous while adapter lists, session
            // starts and stops, and DAP requests report their acknowledgement later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);

    useEffect(() => {
        const cleanup = window.axon.onDebuggerEvent((event) => {
            window.axon.reportDebugApiEvent({
                event: "debug-event",
                payload: event,
            });
        });
        return cleanup;
    }, []);
};
