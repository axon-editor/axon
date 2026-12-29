/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

export interface WebviewApiHostRequest {
    requestId: string;
    operation: "open";
    extensionId: string;
}

export interface WebviewApiHostResult {
    ok: boolean;
    message: string;
}

export interface WebviewApiHostResponse {
    requestId: string;
    result: WebviewApiHostResult;
}
