/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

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

export interface DebuggerAdapterInstallResult {
    ok: boolean;
    message: string;
    status: DebuggerAdapterStatus;
}
