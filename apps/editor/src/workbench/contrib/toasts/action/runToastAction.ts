/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ToastAction, ToastActionResult } from "@axon/toast-api";

const DEFAULT_ACTION_FAILURE_MESSAGE =
    "The toast action could not be completed.";

export const runToastAction = async (
    action: ToastAction,
): Promise<ToastActionResult> => {
    try {
        if (action.type === "link") {
            await window.axon.openExternalLink(action.url);
            return { ok: true, message: "Opened link." };
        }
        // Remote Markdown is fetched and opened in main so the renderer never
        // has to fetch extension-supplied URLs directly.
        const result = await window.axon.openToastMarkdown({
            url: action.url,
            title: action.title,
        });
        if (typeof result?.ok !== "boolean") {
            return {
                ok: false,
                message: "The toast action host returned an invalid result.",
            };
        }
        const message =
            typeof result.message === "string" && result.message.trim()
                ? result.message
                : result.ok
                  ? "Opened Markdown preview."
                  : DEFAULT_ACTION_FAILURE_MESSAGE;
        return { ok: result.ok, message };
    } catch (err) {
        return {
            ok: false,
            message:
                err instanceof Error && err.message.trim()
                    ? err.message
                    : DEFAULT_ACTION_FAILURE_MESSAGE,
        };
    }
};
