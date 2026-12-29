/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Debug API contract. Extensions list managed adapters, start and stop sessions,
// send DAP requests, and subscribe to session events with serializable values.
// Axon owns adapter executables, process spawning, workspace containment, session
// ownership, and the Debugger modal. This package stays separate from the
// extension lifecycle contract so debugger ownership lives with its own API.

export type DebuggerAdapterId = "node" | "go" | "python" | "cpp" | "rust";

export type DebuggerAdapterState =
    | "installed"
    | "available"
    | "missing"
    | "unsupported";

export interface DebuggerAdapterStatus {
    id: DebuggerAdapterId;
    label: string;
    state: DebuggerAdapterState;
    version: string | null;
    detail: string;
}

export interface DebugSourceBreakpoint {
    filePath: string;
    lineNumber: number;
    column?: number;
}

export interface DebugBreakpoint {
    id: number | null;
    verified: boolean;
    filePath: string;
    lineNumber: number;
    message: string | null;
}

export interface DebugThread {
    id: number;
    name: string;
}

export interface DebugStackFrame {
    id: number;
    name: string;
    filePath: string | null;
    lineNumber: number | null;
}

export interface DebugVariable {
    name: string;
    value: string;
    variablesReference: number;
}

export interface DebugConsoleEntry {
    category: string;
    output: string;
}

export type DebugSessionState =
    | "starting"
    | "running"
    | "stopped"
    | "terminated"
    | "error";

export interface DebugSessionSnapshot {
    sessionId: string;
    adapterId: DebuggerAdapterId;
    state: DebugSessionState;
    threads: DebugThread[];
    stackFrames: DebugStackFrame[];
    variables: DebugVariable[];
    breakpoints: DebugBreakpoint[];
    currentThreadId: number | null;
    currentFrameId: number | null;
    console: DebugConsoleEntry[];
    error: string | null;
}

export type DebugClientEvent =
    | { type: "snapshot"; snapshot: DebugSessionSnapshot }
    | { type: "closed"; sessionId: string };

export interface DebugStartRequest {
    adapterId: DebuggerAdapterId;
    program: string;
    cwd: string;
    args: string[];
    rootPath?: string;
    mode?: "debug" | "test" | "exec";
    buildFlags?: string;
    env?: Record<string, string>;
    stopOnEntry?: boolean;
    breakpoints?: DebugSourceBreakpoint[];
}

export interface DebugRequest {
    sessionId: string;
    command: string;
    arguments?: Record<string, unknown>;
}

export interface DebugRequestResult {
    ok: boolean;
    message: string;
    body?: Record<string, unknown>;
}

export interface DebugSessionResult {
    ok: boolean;
    message: string;
    snapshot: DebugSessionSnapshot | null;
}

export interface DebugActionResult {
    ok: boolean;
    message: string;
}

export interface DebugStopRequest {
    sessionId: string;
}

export interface DebugDisposable {
    dispose(): void;
}

export interface DebugRegistry {
    // Adapter queries, session control, and events are scoped to the renderer
    // window that invoked the extension. Main validates requests and routes work
    // back to that renderer so extensions never receive child processes or DOM
    // handles, and adapter installation stays in the Debugger modal.
    listAdapters(): Promise<DebuggerAdapterStatus[]>;
    start(request: DebugStartRequest): Promise<DebugSessionResult>;
    request(request: DebugRequest): Promise<DebugRequestResult>;
    stop(request: DebugStopRequest): Promise<DebugActionResult>;
    onEvent(listener: (event: DebugClientEvent) => void): DebugDisposable;
    openDebugger(): Promise<DebugActionResult>;
}
