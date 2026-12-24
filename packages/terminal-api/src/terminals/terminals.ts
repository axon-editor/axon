/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Terminal API contract. Extensions describe profiles and session operations
// with serializable values; Axon owns the terminal UI, PTY host, websocket
// transport, workspace path checks, and process lifecycle. This package is
// separate from the extension lifecycle contract so terminal ownership stays
// with its own API.

export interface TerminalDisposable {
    dispose(): void;
}

export interface TerminalProfile {
    title?: string;
    command: string;
    args?: string[];
    cwd?: string;
    env?: Record<string, string>;
}

export interface TerminalProfileProvider {
    createProfile(): TerminalProfile | Promise<TerminalProfile>;
}

export interface TerminalCreateSessionRequest {
    profileId?: string;
    cwd?: string;
    env?: Record<string, string>;
}

export interface TerminalSessionInfo {
    id: string;
    profileId?: string;
    title: string;
    cwd: string;
}

export interface TerminalSessionResult {
    ok: boolean;
    message: string;
    session?: TerminalSessionInfo;
}

export interface TerminalActionResult {
    ok: boolean;
    message: string;
}

export interface TerminalDataEvent {
    sessionId: string;
    data: string;
}

export interface TerminalExitEvent {
    sessionId: string;
    exitCode: number | null;
    signal?: string;
}

export interface TerminalRegistry {
    registerTerminalProfile(
        profileId: string,
        provider: TerminalProfileProvider,
    ): TerminalDisposable;
    createSession(
        request: TerminalCreateSessionRequest,
    ): Promise<TerminalSessionResult>;
    sendInput(sessionId: string, data: string): Promise<TerminalActionResult>;
    resize(
        sessionId: string,
        cols: number,
        rows: number,
    ): Promise<TerminalActionResult>;
    killSession(sessionId: string): Promise<TerminalActionResult>;
    listSessions(): Promise<TerminalSessionInfo[]>;
    onData(listener: (event: TerminalDataEvent) => void): TerminalDisposable;
    onExit(listener: (event: TerminalExitEvent) => void): TerminalDisposable;
}
