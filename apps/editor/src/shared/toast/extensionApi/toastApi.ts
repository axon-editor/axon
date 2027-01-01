/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    ToastAction,
    ToastDismissRequest,
    ToastImage,
    ToastLevel,
    ToastShowRequest,
} from "@axon/toast-api";

export type {
    ToastAction,
    ToastDismissRequest,
    ToastImage,
    ToastLevel,
    ToastShowRequest,
};

export interface ToastHostShowRequest extends ToastShowRequest {
    id: string;
    level: ToastLevel;
    durationMs: number;
}

export interface ToastHostDismissRequest {
    id: string;
}

export type ToastApiHostPayload =
    | {
          operation: "show";
          extensionId: string;
          request: ToastHostShowRequest;
      }
    | {
          operation: "dismiss";
          extensionId: string;
          request: ToastHostDismissRequest;
      };

export type ToastApiHostRequest = ToastApiHostPayload & {
    requestId: string;
};

export interface ToastApiHostResult {
    ok: boolean;
    message: string;
}

export interface ToastApiHostResponse {
    requestId: string;
    result: ToastApiHostResult;
}

export interface ToastOpenMarkdownRequest {
    url: string;
    title?: string;
}

export interface ToastOpenMarkdownResult {
    ok: boolean;
    message: string;
}
