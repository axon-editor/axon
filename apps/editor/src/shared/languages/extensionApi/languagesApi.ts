/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    LanguageDiagnosticsEvent,
    LanguageLogEvent,
    LanguageServerStatus,
    LanguageToolStatus,
    LanguagesGetServersRequest,
    LanguagesRefreshDiagnosticsRequest,
    LanguagesStartRequest,
    LanguagesStopRequest,
} from "@axon/languages-api";

export type {
    LanguageDiagnosticsEvent,
    LanguageLogEvent,
    LanguageServerStatus,
    LanguageToolStatus,
    LanguagesGetServersRequest,
    LanguagesRefreshDiagnosticsRequest,
    LanguagesStartRequest,
    LanguagesStopRequest,
};

export type LanguagesApiHostPayload =
    | { operation: "getServers"; request: LanguagesGetServersRequest }
    | { operation: "start"; request: LanguagesStartRequest }
    | { operation: "stop"; request: LanguagesStopRequest }
    | { operation: "refreshDiagnostics"; request: LanguagesRefreshDiagnosticsRequest }
    | { operation: "listTools" }
    | { operation: "openLanguageTools" };

export type LanguagesApiHostRequest = LanguagesApiHostPayload & {
    requestId: string;
};

export interface LanguagesApiHostResult {
    ok: boolean;
    message: string;
    servers?: LanguageServerStatus[];
    serverIds?: string[];
    tools?: LanguageToolStatus[];
}

export interface LanguagesApiHostResponse {
    requestId: string;
    result: LanguagesApiHostResult;
}

export type LanguagesApiEventMessage =
    | { event: "diagnostics"; payload: LanguageDiagnosticsEvent }
    | { event: "log"; payload: LanguageLogEvent };
