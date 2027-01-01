/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Toast API contract. Extensions request transient workbench toasts and dismiss
// them by id. Axon owns validation, timing, positioning, action routing, remote
// Markdown fetching, and rendering. This package stays separate from the
// extension lifecycle contract so toast ownership lives with its own API.

export const TOAST_LEVELS = ["info", "success", "warning", "error"] as const;

export type ToastLevel = (typeof TOAST_LEVELS)[number];

export const DEFAULT_TOAST_DURATION_MS: Record<ToastLevel, number> = {
    info: 4_000,
    success: 4_000,
    warning: 8_000,
    error: 8_000,
};

export const MIN_TOAST_DURATION_MS = 1_000;
export const MAX_TOAST_DURATION_MS = 60_000;
export const MAX_TOAST_TITLE_LENGTH = 120;
export const MAX_TOAST_MESSAGE_LENGTH = 600;
export const MAX_TOAST_ID_LENGTH = 120;
export const MAX_TOAST_IMAGE_URL_LENGTH = 2_048;
export const MAX_TOAST_IMAGE_ALT_LENGTH = 120;
export const MAX_TOAST_ACTION_LABEL_LENGTH = 60;
export const MAX_TOAST_ACTION_URL_LENGTH = 2_048;
export const MAX_TOAST_ACTION_TITLE_LENGTH = 120;

export interface ToastImage {
    url: string;
    alt?: string;
}

export interface ToastLinkAction {
    type: "link";
    label: string;
    url: string;
}

export interface ToastOpenMarkdownAction {
    type: "openMarkdown";
    label: string;
    url: string;
    title?: string;
}

export type ToastAction = ToastLinkAction | ToastOpenMarkdownAction;

export interface ToastShowRequest {
    level?: ToastLevel;
    title?: string;
    message: string;
    image?: ToastImage;
    action?: ToastAction;
    // Supplying an id lets callers replace or dismiss the same toast later.
    // The host scopes ids by extension so extensions cannot collide with each
    // other or with internal Axon toasts.
    id?: string;
    durationMs?: number;
}

export interface ToastDismissRequest {
    id: string;
}

export interface ToastActionResult {
    ok: boolean;
    message: string;
}

export interface ToastRegistry {
    show(request: ToastShowRequest): Promise<ToastActionResult>;
    dismiss(request: ToastDismissRequest): Promise<ToastActionResult>;
}
