/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { WebviewApiHostResult } from "../../../../../shared/webview/extensionApi/webviewApi";

type Validation<T> =
    | { ok: true; value: T }
    | { ok: false; message: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const normalizeWebviewOpenRequest = (
    rawExtensionId: unknown,
): Validation<string> => {
    if (
        typeof rawExtensionId !== "string" ||
        rawExtensionId.trim().length === 0
    ) {
        return { ok: false, message: "Extension id is required." };
    }
    return { ok: true, value: rawExtensionId.trim() };
};

export const normalizeWebviewHostResult = (
    raw: unknown,
): WebviewApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The webview host returned an invalid result.",
        };
    }
    return {
        ok: raw.ok,
        message:
            typeof raw.message === "string"
                ? raw.message
                : raw.ok
                  ? "Opened extension webview."
                  : "Webview operation failed.",
    };
};
