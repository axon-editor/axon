/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    DEFAULT_TOAST_DURATION_MS,
    MAX_TOAST_DURATION_MS,
    MIN_TOAST_DURATION_MS,
    type ToastAction,
    type ToastImage,
    type ToastLevel,
} from "@axon/toast-api";

export const MAX_VISIBLE_TOASTS = 5;

const INTERNAL_TOAST_ID_PREFIX = "internal:";

export interface WorkbenchToast {
    id: string;
    level: ToastLevel;
    title?: string;
    message: string;
    image?: ToastImage;
    action?: ToastAction;
    durationMs: number;
    revision: number;
}

export const resolveToastDurationMs = (
    level: ToastLevel,
    durationMs?: number,
) => {
    if (typeof durationMs === "number" && Number.isFinite(durationMs)) {
        // Internal callers can pass durations outside the extension API range,
        // so the store still clamps them to keep timed dismissal predictable.
        return Math.min(
            MAX_TOAST_DURATION_MS,
            Math.max(MIN_TOAST_DURATION_MS, Math.round(durationMs)),
        );
    }
    return DEFAULT_TOAST_DURATION_MS[level];
};

export const createInternalToastId = () =>
    `${INTERNAL_TOAST_ID_PREFIX}${crypto.randomUUID()}`;
