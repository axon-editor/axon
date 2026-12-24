/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { TerminalSession } from "@axon-editor/platform/terminal/protocol/terminalProtocol";
import type { TerminalLaunchOptions } from "@axon-editor/shared/terminal/terminalLaunch";

export interface TerminalTab {
    id: string;
    title: string;
}

export interface TerminalSessionShellOptions {
    extensionOwnerId?: string;
    profileId?: string;
    launchOptions?: TerminalLaunchOptions;
}

export const createTerminalSessionShell = (
    workingDirectory: string | null,
    cwdSynced = false,
    options: TerminalSessionShellOptions = {},
): TerminalSession => {
    // Fresh tabs and adopted window tabs share one factory so optional extension
    // ownership and launch fields cannot drift between those creation paths.
    return {
        container: null,
        term: null,
        fitAddon: null,
        rendererController: null,
        suggestionController: null,
        ws: null,
        reconnectTimer: null,
        connectionFailureCount: 0,
        resizeDebounceTimer: null,
        resizeObserver: null,
        dataDisposable: null,
        multilineDisposable: null,
        workingDirectory,
        cwdSynced,
        receivedBytes: 0,
        lastAckedBytes: 0,
        ackTimer: null,
        pendingXtermWriteBytes: 0,
        inputQueue: [],
        queuedInputBytes: 0,
        lastResizeCols: null,
        lastResizeRows: null,
        disposed: false,
        terminating: false,
        parked: false,
        extensionOwnerId: options.extensionOwnerId ?? null,
        extensionProfileId: options.profileId ?? null,
        launchOptions: options.launchOptions,
        pendingResize: null,
        extensionExitReported: false,
    };
};
