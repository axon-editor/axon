/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    DEFAULT_TOAST_DURATION_MS,
    MAX_TOAST_ACTION_LABEL_LENGTH,
    MAX_TOAST_ACTION_TITLE_LENGTH,
    MAX_TOAST_ACTION_URL_LENGTH,
    MAX_TOAST_DURATION_MS,
    MAX_TOAST_ID_LENGTH,
    MAX_TOAST_IMAGE_ALT_LENGTH,
    MAX_TOAST_IMAGE_URL_LENGTH,
    MAX_TOAST_MESSAGE_LENGTH,
    MAX_TOAST_TITLE_LENGTH,
    MIN_TOAST_DURATION_MS,
    TOAST_LEVELS,
    type ToastAction,
    type ToastImage,
    type ToastLevel,
} from "@axon/toast-api";
import type {
    ToastApiHostResult,
    ToastOpenMarkdownRequest,
} from "../../../../../shared/toast/extensionApi/toastApi";
import {
    isExternalHandlerUrl,
    isHttpsUrl,
} from "../../../../../shared/url/externalUrl";

type Validation<T> =
    | { ok: true; value: T }
    | { ok: false; message: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export interface NormalizedToastShowRequest {
    level: ToastLevel;
    title?: string;
    message: string;
    image?: ToastImage;
    action?: ToastAction;
    id?: string;
    durationMs: number;
}

export const normalizeToastExtensionId = (
    raw: unknown,
): Validation<string> => {
    if (typeof raw !== "string" || raw.trim().length === 0) {
        return { ok: false, message: "Extension id is required." };
    }
    return { ok: true, value: raw.trim() };
};

// Encoding both halves of the scoped id keeps an extension from colliding with
// another extension's namespace even when either id contains separator chars.
export const scopeToastId = (extensionId: string, localId: string) =>
    `extension:${encodeURIComponent(extensionId)}:${encodeURIComponent(localId)}`;

const normalizeOptionalString = (
    raw: unknown,
    label: string,
    maxLength: number,
): Validation<string | undefined> => {
    if (raw === undefined || raw === null) {
        return { ok: true, value: undefined };
    }
    if (typeof raw !== "string") {
        return { ok: false, message: `${label} must be a string.` };
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
        return { ok: true, value: undefined };
    }
    if (trimmed.length > maxLength) {
        return {
            ok: false,
            message: `${label} must be ${maxLength} characters or fewer.`,
        };
    }
    return { ok: true, value: trimmed };
};

const normalizeToastLevel = (raw: unknown): Validation<ToastLevel> => {
    if (raw === undefined || raw === null) {
        return { ok: true, value: "info" };
    }
    if (
        typeof raw !== "string" ||
        !(TOAST_LEVELS as readonly string[]).includes(raw)
    ) {
        return {
            ok: false,
            message: "Toast level must be info, success, warning, or error.",
        };
    }
    return { ok: true, value: raw as ToastLevel };
};

const normalizeToastDuration = (
    raw: unknown,
    level: ToastLevel,
): Validation<number> => {
    if (raw === undefined || raw === null) {
        return { ok: true, value: DEFAULT_TOAST_DURATION_MS[level] };
    }
    if (typeof raw !== "number" || !Number.isInteger(raw)) {
        return {
            ok: false,
            message: `Toast duration must be an integer between ${MIN_TOAST_DURATION_MS} and ${MAX_TOAST_DURATION_MS} milliseconds.`,
        };
    }
    if (raw < MIN_TOAST_DURATION_MS || raw > MAX_TOAST_DURATION_MS) {
        return {
            ok: false,
            message: `Toast duration must be between ${MIN_TOAST_DURATION_MS} and ${MAX_TOAST_DURATION_MS} milliseconds.`,
        };
    }
    return { ok: true, value: raw };
};

const normalizeToastImage = (
    raw: unknown,
): Validation<ToastImage | undefined> => {
    if (raw === undefined || raw === null) {
        return { ok: true, value: undefined };
    }
    if (!isRecord(raw)) {
        return { ok: false, message: "Toast image must be an object." };
    }
    if (typeof raw.url !== "string" || raw.url.trim().length === 0) {
        return { ok: false, message: "Toast image URL is required." };
    }
    const url = raw.url.trim();
    if (url.length > MAX_TOAST_IMAGE_URL_LENGTH) {
        return {
            ok: false,
            message: `Toast image URL must be ${MAX_TOAST_IMAGE_URL_LENGTH} characters or fewer.`,
        };
    }
    if (!isHttpsUrl(url)) {
        return { ok: false, message: "Toast image URL must be an HTTPS URL." };
    }
    const alt = normalizeOptionalString(
        raw.alt,
        "Toast image alt",
        MAX_TOAST_IMAGE_ALT_LENGTH,
    );
    if (!alt.ok) return alt;
    return {
        ok: true,
        value: alt.value ? { url, alt: alt.value } : { url },
    };
};

const normalizeToastAction = (
    raw: unknown,
): Validation<ToastAction | undefined> => {
    if (raw === undefined || raw === null) {
        return { ok: true, value: undefined };
    }
    if (!isRecord(raw)) {
        return { ok: false, message: "Toast action must be an object." };
    }
    if (raw.type !== "link" && raw.type !== "openMarkdown") {
        return {
            ok: false,
            message: "Toast action type must be link or openMarkdown.",
        };
    }
    if (typeof raw.label !== "string" || raw.label.trim().length === 0) {
        return { ok: false, message: "Toast action label is required." };
    }
    const label = raw.label.trim();
    if (label.length > MAX_TOAST_ACTION_LABEL_LENGTH) {
        return {
            ok: false,
            message: `Toast action label must be ${MAX_TOAST_ACTION_LABEL_LENGTH} characters or fewer.`,
        };
    }
    if (typeof raw.url !== "string" || raw.url.trim().length === 0) {
        return { ok: false, message: "Toast action URL is required." };
    }
    const url = raw.url.trim();
    if (url.length > MAX_TOAST_ACTION_URL_LENGTH) {
        return {
            ok: false,
            message: `Toast action URL must be ${MAX_TOAST_ACTION_URL_LENGTH} characters or fewer.`,
        };
    }
    if (raw.type === "link") {
        if (!isExternalHandlerUrl(url)) {
            return {
                ok: false,
                message:
                    "Toast link action URL must use http, https, mailto, or tel.",
            };
        }
        return { ok: true, value: { type: "link", label, url } };
    }
    if (!isHttpsUrl(url)) {
        return {
            ok: false,
            message: "Toast Markdown action URL must be an HTTPS URL.",
        };
    }
    const title = normalizeOptionalString(
        raw.title,
        "Toast action title",
        MAX_TOAST_ACTION_TITLE_LENGTH,
    );
    if (!title.ok) return title;
    return {
        ok: true,
        value: title.value
            ? { type: "openMarkdown", label, url, title: title.value }
            : { type: "openMarkdown", label, url },
    };
};

export const normalizeToastShowRequest = (
    raw: unknown,
): Validation<NormalizedToastShowRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A toast request must be an object." };
    }
    if (typeof raw.message !== "string" || raw.message.trim().length === 0) {
        return { ok: false, message: "Toast message is required." };
    }
    if (raw.message.length > MAX_TOAST_MESSAGE_LENGTH) {
        return {
            ok: false,
            message: `Toast message must be ${MAX_TOAST_MESSAGE_LENGTH} characters or fewer.`,
        };
    }
    const level = normalizeToastLevel(raw.level);
    if (!level.ok) return level;
    const title = normalizeOptionalString(
        raw.title,
        "Toast title",
        MAX_TOAST_TITLE_LENGTH,
    );
    if (!title.ok) return title;
    let id: string | undefined;
    if (raw.id !== undefined && raw.id !== null) {
        if (typeof raw.id !== "string" || raw.id.trim().length === 0) {
            return { ok: false, message: "Toast id must be a non-empty string." };
        }
        id = raw.id.trim();
        if (id.length > MAX_TOAST_ID_LENGTH) {
            return {
                ok: false,
                message: `Toast id must be ${MAX_TOAST_ID_LENGTH} characters or fewer.`,
            };
        }
    }
    const duration = normalizeToastDuration(raw.durationMs, level.value);
    if (!duration.ok) return duration;
    const image = normalizeToastImage(raw.image);
    if (!image.ok) return image;
    const action = normalizeToastAction(raw.action);
    if (!action.ok) return action;

    const value: NormalizedToastShowRequest = {
        level: level.value,
        message: raw.message,
        durationMs: duration.value,
    };
    if (title.value !== undefined) value.title = title.value;
    if (id !== undefined) value.id = id;
    if (image.value !== undefined) value.image = image.value;
    if (action.value !== undefined) value.action = action.value;
    return { ok: true, value };
};

export const normalizeToastDismissRequest = (
    raw: unknown,
): Validation<{ id: string }> => {
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "A toast dismiss request must be an object.",
        };
    }
    if (typeof raw.id !== "string" || raw.id.trim().length === 0) {
        return { ok: false, message: "Toast id is required." };
    }
    const id = raw.id.trim();
    if (id.length > MAX_TOAST_ID_LENGTH) {
        return {
            ok: false,
            message: `Toast id must be ${MAX_TOAST_ID_LENGTH} characters or fewer.`,
        };
    }
    return { ok: true, value: { id } };
};

export const normalizeToastOpenMarkdownRequest = (
    raw: unknown,
): Validation<ToastOpenMarkdownRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Markdown request must be an object." };
    }
    if (typeof raw.url !== "string" || raw.url.trim().length === 0) {
        return { ok: false, message: "A Markdown URL is required." };
    }
    const url = raw.url.trim();
    if (url.length > MAX_TOAST_ACTION_URL_LENGTH) {
        return {
            ok: false,
            message: `Markdown URL must be ${MAX_TOAST_ACTION_URL_LENGTH} characters or fewer.`,
        };
    }
    if (!isHttpsUrl(url)) {
        return {
            ok: false,
            message: "Toast Markdown URL must be an HTTPS URL.",
        };
    }
    const title = normalizeOptionalString(
        raw.title,
        "Markdown title",
        MAX_TOAST_ACTION_TITLE_LENGTH,
    );
    if (!title.ok) return title;
    const value: ToastOpenMarkdownRequest = { url };
    if (title.value !== undefined) value.title = title.value;
    return { ok: true, value };
};

export const normalizeToastHostResult = (
    raw: unknown,
): ToastApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The toast host returned an invalid result.",
        };
    }
    return {
        ok: raw.ok,
        message:
            typeof raw.message === "string"
                ? raw.message
                : raw.ok
                  ? "Toast operation completed."
                  : "Toast operation failed.",
    };
};
