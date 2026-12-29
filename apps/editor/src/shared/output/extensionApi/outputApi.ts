/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    OutputAppendRequest,
    OutputEntry,
    OutputGetRequest,
} from "@axon/output-api";

export type {
    OutputAppendRequest,
    OutputEntry,
    OutputGetRequest,
};

export type OutputApiHostPayload =
    | {
          operation: "append";
          extensionId: string;
          request: OutputAppendRequest;
      }
    | { operation: "get"; request: OutputGetRequest }
    | { operation: "open" };

export type OutputApiHostRequest = OutputApiHostPayload & {
    requestId: string;
};

export interface OutputApiHostResult {
    ok: boolean;
    message: string;
    entries?: OutputEntry[];
}

export interface OutputApiHostResponse {
    requestId: string;
    result: OutputApiHostResult;
}
