/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { ToastShowRequest } from "@axon/toast-api";
import {
    MAX_VISIBLE_TOASTS,
    createInternalToastId,
    resolveToastDurationMs,
    type WorkbenchToast,
} from "../model/toastModel";

type ToastListener = () => void;

let toasts: WorkbenchToast[] = [];
const listeners = new Set<ToastListener>();

const emit = () => {
    // Snapshot arrays are replaced on every mutation, so notifying listeners
    // after the assignment keeps useSyncExternalStore referentially stable.
    for (const listener of listeners) listener();
};

export const subscribeToToasts = (listener: ToastListener) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const getToastSnapshot = () => toasts;

export const showToast = (input: ToastShowRequest): WorkbenchToast => {
    const level = input.level ?? "info";
    const id = input.id?.trim() || createInternalToastId();
    const nextToast: WorkbenchToast = {
        id,
        level,
        message: input.message,
        durationMs: resolveToastDurationMs(level, input.durationMs),
        revision: 1,
    };
    if (input.title !== undefined) nextToast.title = input.title;
    if (input.image !== undefined) nextToast.image = input.image;
    if (input.action !== undefined) nextToast.action = input.action;

    const existingIndex = toasts.findIndex((toast) => toast.id === id);
    if (existingIndex >= 0) {
        // Updating in place keeps the toast's stack slot stable while the
        // revision bump tells the card to restart its dismissal timer.
        const existing = toasts[existingIndex];
        const updated: WorkbenchToast = {
            ...nextToast,
            revision: existing.revision + 1,
        };
        toasts = [
            ...toasts.slice(0, existingIndex),
            updated,
            ...toasts.slice(existingIndex + 1),
        ];
        emit();
        return updated;
    }

    const appended = [...toasts, nextToast];
    const overflow = appended.length - MAX_VISIBLE_TOASTS;
    toasts = overflow > 0 ? appended.slice(overflow) : appended;
    emit();
    return nextToast;
};

export const dismissToast = (id: string) => {
    const index = toasts.findIndex((toast) => toast.id === id);
    if (index < 0) return false;
    toasts = [...toasts.slice(0, index), ...toasts.slice(index + 1)];
    emit();
    return true;
};

export const clearToasts = () => {
    if (toasts.length === 0) return;
    toasts = [];
    emit();
};
