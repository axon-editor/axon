/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    TabCloseRequest,
    TabInfo,
    TabOpenFileRequest,
    TabOpenResult,
} from "@axon/tabs-api";

export type { TabCloseRequest, TabInfo, TabOpenFileRequest, TabOpenResult };

export type TabsHostPayload =
    | { operation: "openFile"; request: TabOpenFileRequest }
    | { operation: "close"; request: TabCloseRequest }
    | { operation: "reveal"; path: string }
    | { operation: "list" }
    | { operation: "getActive" };

export type TabsHostRequest = TabsHostPayload & { requestId: string };

export interface TabsHostResult {
    ok: boolean;
    message: string;
    tab?: TabInfo;
    tabs?: TabInfo[];
    active?: TabInfo | null;
}

export interface TabsHostResponse {
    requestId: string;
    result: TabsHostResult;
}
