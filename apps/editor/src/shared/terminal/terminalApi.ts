/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    TerminalActionResult,
    TerminalDataEvent,
    TerminalExitEvent,
    TerminalSessionInfo,
} from "@axon/terminal-api";
import type { TerminalLaunchOptions } from "./terminalLaunch";

export type {
    TerminalActionResult,
    TerminalDataEvent,
    TerminalExitEvent,
    TerminalSessionInfo,
};

export interface TerminalApiCreatePayload {
    extensionId: string;
    cwd?: string;
    profileId?: string;
    title?: string;
    launch?: TerminalLaunchOptions;
}

export type TerminalApiHostPayload =
    | { operation: "createSession"; payload: TerminalApiCreatePayload }
    | {
          operation: "sendInput";
          extensionId: string;
          sessionId: string;
          data: string;
      }
    | {
          operation: "resize";
          extensionId: string;
          sessionId: string;
          cols: number;
          rows: number;
      }
    | { operation: "killSession"; extensionId: string; sessionId: string }
    | { operation: "listSessions"; extensionId: string };

export type TerminalApiHostRequest = TerminalApiHostPayload & {
    requestId: string;
};

export interface TerminalApiHostResult {
    ok: boolean;
    message: string;
    session?: TerminalSessionInfo;
    sessions?: TerminalSessionInfo[];
}

export interface TerminalApiHostResponse {
    requestId: string;
    result: TerminalApiHostResult;
}

export type TerminalApiEvent =
    | { event: "data"; sessionId: string; data: string }
    | { event: "exit"; sessionId: string; exitCode: number | null };
