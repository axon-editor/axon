/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type { TerminalSessionInfo } from "@axon/terminal-api";
import {
    isVirtualTabUri,
    resolveTabPath,
} from "@axon-editor/shared/tabs/paths";
import type {
    TerminalApiHostRequest,
    TerminalApiHostResult,
} from "@axon-editor/shared/terminal/terminalApi";
import type { TerminalLaunchOptions } from "@axon-editor/shared/terminal/terminalLaunch";

interface UseTerminalApiHostOptions {
    folderPath: string | null;
    createSession: (options: {
        cwd?: string | null;
        profileId?: string | null;
        title?: string;
        launchOptions?: TerminalLaunchOptions;
        extensionOwnerId: string;
    }) => TerminalSessionInfo;
    sendInput: (sessionId: string, data: string) => boolean;
    resize: (sessionId: string, cols: number, rows: number) => boolean;
    kill: (sessionId: string) => boolean;
    list: () => TerminalSessionInfo[];
    onShowTerminal: () => void;
}

export const useTerminalApiHost = ({
    folderPath,
    createSession,
    sendInput,
    resize,
    kill,
    list,
    onShowTerminal,
}: UseTerminalApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: TerminalApiHostRequest) => {
            const respond = (result: TerminalApiHostResult) => {
                // Main resolves the extension call only after this acknowledgement, so
                // every branch including validation failures must report a result.
                window.axon.reportTerminalApiResult(request.requestId, result);
            };

            if (request.operation === "createSession") {
                const { payload } = request;
                if (!folderPath) {
                    respond({
                        ok: false,
                        message: "Open a workspace before creating terminals.",
                    });
                    return;
                }
                if (payload.cwd && isVirtualTabUri(payload.cwd)) {
                    respond({
                        ok: false,
                        message: "Terminal cwd must be a filesystem path.",
                    });
                    return;
                }
                const resolvedCwd = payload.cwd
                    ? resolveTabPath(payload.cwd, folderPath)
                    : folderPath;
                const session = createSession({
                    cwd: resolvedCwd,
                    profileId: payload.profileId,
                    title: payload.title,
                    launchOptions: payload.launch,
                    extensionOwnerId: payload.extensionId,
                });
                // Creating a session is a user-visible action, so reveal the terminal
                // panel the same way the new-terminal command does.
                onShowTerminal();
                respond({
                    ok: true,
                    message: `Created terminal session ${session.id}.`,
                    session,
                });
                return;
            }

            if (request.operation === "sendInput") {
                const sent = sendInput(request.sessionId, request.data);
                respond(
                    sent
                        ? { ok: true, message: "Sent terminal input." }
                        : {
                              ok: false,
                              message: `No terminal session matches ${request.sessionId}.`,
                          },
                );
                return;
            }

            if (request.operation === "resize") {
                const resized = resize(
                    request.sessionId,
                    request.cols,
                    request.rows,
                );
                respond(
                    resized
                        ? { ok: true, message: "Resized terminal session." }
                        : {
                              ok: false,
                              message: `No terminal session matches ${request.sessionId}.`,
                          },
                );
                return;
            }

            if (request.operation === "killSession") {
                const killed = kill(request.sessionId);
                respond(
                    killed
                        ? { ok: true, message: "Terminated terminal session." }
                        : {
                              ok: false,
                              message: `No terminal session matches ${request.sessionId}.`,
                          },
                );
                return;
            }

            respond({
                ok: true,
                message: "Listed terminal sessions.",
                sessions: list(),
            });
        },
        [
            createSession,
            folderPath,
            kill,
            list,
            onShowTerminal,
            resize,
            sendInput,
        ],
    );

    useEffect(() => {
        const cleanup = window.axon.onTerminalApiRequest((request) => {
            // The listener stays synchronous for IPC while the async handler reports
            // the result after the terminal manager creates or mutates the session.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);
};
