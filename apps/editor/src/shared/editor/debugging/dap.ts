/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { DebuggerAdapterId } from "./debugger";

export interface DapLaunchRequest {
    adapterId: DebuggerAdapterId;
    program: string;
    cwd: string;
    args: string[];
    mode?: "debug" | "test" | "exec";
    buildFlags?: string;
    env?: Record<string, string>;
    stopOnEntry?: boolean;
    breakpoints?: DapSourceBreakpoint[];
}

export interface DapSourceBreakpoint {
    filePath: string;
    lineNumber: number;
    column?: number;
}

export interface DapBreakpoint {
    id: number | null;
    verified: boolean;
    filePath: string;
    lineNumber: number;
    message: string | null;
}

export interface DapThread {
    id: number;
    name: string;
}

export interface DapStackFrame {
    id: number;
    name: string;
    filePath: string | null;
    lineNumber: number | null;
}

export interface DapVariable {
    name: string;
    value: string;
    variablesReference: number;
}

export interface DapConsoleEntry {
    category: string;
    output: string;
}

export type DapSessionState =
    | "starting"
    | "running"
    | "stopped"
    | "terminated"
    | "error";

export interface DapSessionSnapshot {
    sessionId: string;
    adapterId: DebuggerAdapterId;
    state: DapSessionState;
    threads: DapThread[];
    stackFrames: DapStackFrame[];
    variables: DapVariable[];
    breakpoints: DapBreakpoint[];
    currentThreadId: number | null;
    currentFrameId: number | null;
    console: DapConsoleEntry[];
    error: string | null;
}

export type DapClientEvent =
    | { type: "snapshot"; snapshot: DapSessionSnapshot }
    | { type: "closed"; sessionId: string };
