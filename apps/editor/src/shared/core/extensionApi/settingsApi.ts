/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    AxonSettings,
    SettingsGetDefaultsRequest,
    SettingsGetRequest,
    SettingsPatch,
    SettingsPreviewRequest,
    SettingsResetRequest,
    SettingsRootRequest,
    SettingsSetRequest,
    SettingsUpdateRequest,
} from "@axon/settings-api";

export type {
    AxonSettings,
    SettingsGetDefaultsRequest,
    SettingsGetRequest,
    SettingsPatch,
    SettingsPreviewRequest,
    SettingsResetRequest,
    SettingsRootRequest,
    SettingsSetRequest,
    SettingsUpdateRequest,
};

export type SettingsApiHostPayload =
    | { operation: "get"; request: SettingsGetRequest }
    | { operation: "getDefaults"; request: SettingsGetDefaultsRequest }
    | { operation: "set"; request: SettingsSetRequest }
    | { operation: "update"; request: SettingsUpdateRequest }
    | { operation: "reset"; request: SettingsResetRequest }
    | { operation: "preview"; request: SettingsPreviewRequest }
    | { operation: "clearPreview" }
    | { operation: "open" };

export type SettingsApiHostRequest = SettingsApiHostPayload & {
    requestId: string;
};

export interface SettingsApiHostResult {
    ok: boolean;
    message: string;
    settings?: AxonSettings;
    defaults?: AxonSettings;
    value?: unknown;
}

export interface SettingsApiHostResponse {
    requestId: string;
    result: SettingsApiHostResult;
}

export interface SettingsApiChangedEvent {
    rootPath: string | null;
    settings: AxonSettings;
    changedKeys: string[];
}

export interface SettingsApiEventMessage {
    event: "settings-changed";
    payload: SettingsApiChangedEvent;
}
