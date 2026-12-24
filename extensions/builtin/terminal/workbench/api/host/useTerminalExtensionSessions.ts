/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    useCallback,
    type Dispatch,
    type MutableRefObject,
    type SetStateAction,
} from "react";
import { TERMINAL_PROTOCOL } from "@axon/protocol";
import type { TerminalSessionInfo } from "@axon/terminal-api";
import {
    createTerminalId,
    getFolderName,
    type TerminalSession,
} from "@axon-editor/platform/terminal/protocol/terminalProtocol";
import { sendOrQueueTerminalInput } from "@axon-editor/platform/terminal/session/terminalSessionIo";
import type { TerminalLaunchOptions } from "@axon-editor/shared/terminal/terminalLaunch";
import {
    createTerminalSessionShell,
    type TerminalTab,
} from "./terminalSessionShell";

interface UseTerminalExtensionSessionsOptions {
    closeTab: (id: string) => void;
    sessionsRef: MutableRefObject<Record<string, TerminalSession>>;
    setActiveTabId: Dispatch<SetStateAction<string | null>>;
    setTabs: Dispatch<SetStateAction<TerminalTab[]>>;
    suppressAutoCreateRef: MutableRefObject<boolean>;
    tabs: TerminalTab[];
    workingDirectory: string | null;
}

export const useTerminalExtensionSessions = ({
    closeTab,
    sessionsRef,
    setActiveTabId,
    setTabs,
    suppressAutoCreateRef,
    tabs,
    workingDirectory,
}: UseTerminalExtensionSessionsOptions) => {
    const createExtensionSession = useCallback(
        (options: {
            cwd?: string | null;
            profileId?: string | null;
            title?: string;
            launchOptions?: TerminalLaunchOptions;
            extensionOwnerId: string;
        }): TerminalSessionInfo => {
            const id = createTerminalId();
            const sessionWorkingDirectory = options.cwd ?? workingDirectory;
            const title =
                options.title?.trim() ||
                options.profileId?.trim() ||
                getFolderName(sessionWorkingDirectory);
            suppressAutoCreateRef.current = false;
            // Add the tab and session record in the same handler so the first render
            // of the terminal panel already sees the extension-created tab.
            setTabs((currentTabs) => [...currentTabs, { id, title }]);
            setActiveTabId(id);
            sessionsRef.current[id] = createTerminalSessionShell(
                sessionWorkingDirectory,
                false,
                {
                    extensionOwnerId: options.extensionOwnerId,
                    profileId: options.profileId ?? undefined,
                    launchOptions: options.launchOptions,
                },
            );
            // Return only serializable metadata. The extension never receives the
            // xterm instance, websocket, or session record owned by this hook.
            return {
                id,
                title,
                cwd: sessionWorkingDirectory ?? "",
                profileId: options.profileId ?? undefined,
            };
        },
        [
            setActiveTabId,
            setTabs,
            suppressAutoCreateRef,
            sessionsRef,
            workingDirectory,
        ],
    );

    const sendExtensionInput = useCallback(
        (sessionId: string, data: string) => {
            const session = sessionsRef.current[sessionId];
            if (!session || session.disposed) return false;
            // Reuse the normal input queue so input sent during a reconnect is not
            // silently dropped before the websocket opens.
            sendOrQueueTerminalInput(session, data);
            return true;
        },
        [sessionsRef],
    );

    const resizeExtensionSession = useCallback(
        (sessionId: string, cols: number, rows: number) => {
            const session = sessionsRef.current[sessionId];
            if (!session || session.disposed) return false;
            if (session.ws?.readyState === WebSocket.OPEN) {
                session.lastResizeCols = cols;
                session.lastResizeRows = rows;
                session.ws.send(
                    JSON.stringify({
                        type: TERMINAL_PROTOCOL.control.resize,
                        cols,
                        rows,
                    }),
                );
            } else {
                // Keep the requested size until the socket opens, then ws.onopen
                // applies it after the initial fit resize.
                session.pendingResize = { cols, rows };
            }
            return true;
        },
        [sessionsRef],
    );

    const killExtensionSession = useCallback(
        (sessionId: string) => {
            if (!sessionsRef.current[sessionId]) return false;
            // Closing the tab runs the normal terminate path and reports exit to the
            // extension host through disposeSession.
            closeTab(sessionId);
            return true;
        },
        [closeTab, sessionsRef],
    );

    const listExtensionSessions = useCallback((): TerminalSessionInfo[] => {
        const sessions: TerminalSessionInfo[] = [];
        for (const tab of tabs) {
            const session = sessionsRef.current[tab.id];
            if (!session?.extensionOwnerId) continue;
            sessions.push({
                id: tab.id,
                title: tab.title,
                cwd: session.workingDirectory ?? "",
                profileId: session.extensionProfileId ?? undefined,
            });
        }
        return sessions;
    }, [sessionsRef, tabs]);

    return {
        createExtensionSession,
        sendExtensionInput,
        resizeExtensionSession,
        killExtensionSession,
        listExtensionSessions,
    };
};
