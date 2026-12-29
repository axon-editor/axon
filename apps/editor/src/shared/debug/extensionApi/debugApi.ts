/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    DebugClientEvent,
    DebugRequest,
    DebugSessionSnapshot,
    DebugStartRequest,
    DebugStopRequest,
    DebuggerAdapterStatus,
} from "@axon/debug-api";

export type {
    DebugClientEvent,
    DebugRequest,
    DebugSessionSnapshot,
    DebugStartRequest,
    DebugStopRequest,
    DebuggerAdapterStatus,
};

export type DebugApiHostPayload =
    | { operation: "listAdapters" }
    | { operation: "start"; request: DebugStartRequest }
    | { operation: "request"; request: DebugRequest }
    | { operation: "stop"; request: DebugStopRequest }
    | { operation: "openDebugger" };

export type DebugApiHostRequest = DebugApiHostPayload & {
    requestId: string;
};

export interface DebugApiHostResult {
    ok: boolean;
    message: string;
    adapters?: DebuggerAdapterStatus[];
    snapshot?: DebugSessionSnapshot | null;
    body?: Record<string, unknown>;
}

export interface DebugApiHostResponse {
    requestId: string;
    result: DebugApiHostResult;
}

export type DebugApiEventMessage = {
    event: "debug-event";
    payload: DebugClientEvent;
};
