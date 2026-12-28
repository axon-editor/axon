/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    SettingsGetDefaultsRequest,
    SettingsGetRequest,
    SettingsPatch,
    SettingsPreviewRequest,
    SettingsResetRequest,
    SettingsRootRequest,
    SettingsSetRequest,
    SettingsUpdateRequest,
} from "@axon/settings-api";
import { normalizeSettings } from "../../../../shared/core/settings";
import type {
    SettingsApiChangedEvent,
    SettingsApiHostResult,
} from "../../../../shared/core/extensionApi/settingsApi";

type Validation<T> =
    | { ok: true; request: T }
    | { ok: false; message: string };

const SETTING_KEY_PATTERN = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const readOptionalKey = (
    raw: unknown,
    label: string,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, value: undefined };
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: `${label} cannot be empty.` };
    }
    const trimmed = raw.trim();
    if (!SETTING_KEY_PATTERN.test(trimmed)) {
        return {
            ok: false,
            message: `${label} must use dot-separated setting names.`,
        };
    }
    return { ok: true, value: trimmed };
};

const readRequiredKey = (
    raw: unknown,
    label: string,
): { ok: true; value: string } | { ok: false; message: string } => {
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: `${label} is required.` };
    }
    const trimmed = raw.trim();
    if (!SETTING_KEY_PATTERN.test(trimmed)) {
        return {
            ok: false,
            message: `${label} must use dot-separated setting names.`,
        };
    }
    return { ok: true, value: trimmed };
};

const readOptionalRootPath = (
    raw: unknown,
): { ok: true; value: string | null | undefined } | { ok: false; message: string } => {
    if (raw === undefined) return { ok: true, value: undefined };
    if (raw === null) return { ok: true, value: null };
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: "Settings root path must be a string or null." };
    }
    return { ok: true, value: raw.trim() };
};

const normalizeValue = (
    raw: unknown,
    depth = 0,
): { ok: true; value: unknown } | { ok: false; message: string } => {
    // Settings files are JSON, so rejecting non-JSON values here keeps an
    // extension from sending functions or Infinity over the host boundary and
    // having normalizeSettings silently rewrite them on save.
    if (depth > 8) {
        return { ok: false, message: "Setting value is nested too deeply." };
    }
    if (raw === null || typeof raw === "boolean" || typeof raw === "string") {
        return { ok: true, value: raw };
    }
    if (typeof raw === "number") {
        return Number.isFinite(raw)
            ? { ok: true, value: raw }
            : { ok: false, message: "Setting value must be a finite number." };
    }
    if (Array.isArray(raw)) {
        const items: unknown[] = [];
        for (const item of raw) {
            const normalized = normalizeValue(item, depth + 1);
            if (!normalized.ok) return normalized;
            items.push(normalized.value);
        }
        return { ok: true, value: items };
    }
    if (isRecord(raw)) {
        const result: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(raw)) {
            if (!key || FORBIDDEN_KEYS.has(key)) {
                return { ok: false, message: "Settings patch contains an invalid key." };
            }
            const normalized = normalizeValue(value, depth + 1);
            if (!normalized.ok) return normalized;
            result[key] = normalized.value;
        }
        return { ok: true, value: result };
    }
    return { ok: false, message: "Setting value must be JSON-compatible." };
};

const normalizePatchObject = (
    raw: unknown,
): { ok: true; value: SettingsPatch } | { ok: false; message: string } => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A settings patch must be an object." };
    }
    if (Object.keys(raw).length === 0) {
        return { ok: false, message: "A settings patch cannot be empty." };
    }
    const normalized = normalizeValue(raw);
    if (!normalized.ok) return normalized;
    return { ok: true, value: normalized.value as SettingsPatch };
};

const withRootPath = <T extends SettingsRootRequest>(
    request: Omit<T, "rootPath">,
    rootPath: string | null | undefined,
): T =>
    ({
        ...request,
        ...(rootPath === undefined ? {} : { rootPath }),
    }) as T;

export const normalizeGetRequest = (
    raw: unknown,
): Validation<SettingsGetRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A settings request must be an object." };
    }
    const key = readOptionalKey(raw.key, "Settings key");
    if (!key.ok) return key;
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: withRootPath<SettingsGetRequest>(
            key.value === undefined ? {} : { key: key.value },
            rootPath.value,
        ),
    };
};

export const normalizeGetDefaultsRequest = (
    raw: unknown,
): Validation<SettingsGetDefaultsRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A settings request must be an object." };
    }
    const key = readOptionalKey(raw.key, "Settings key");
    if (!key.ok) return key;
    return {
        ok: true,
        request: key.value === undefined ? {} : { key: key.value },
    };
};

export const normalizeSetRequest = (
    raw: unknown,
): Validation<SettingsSetRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A settings update must be an object." };
    }
    const key = readRequiredKey(raw.key, "Settings key");
    if (!key.ok) return key;
    if (!Object.prototype.hasOwnProperty.call(raw, "value")) {
        return { ok: false, message: "Setting value is required." };
    }
    const value = normalizeValue(raw.value);
    if (!value.ok) return value;
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: withRootPath<SettingsSetRequest>(
            { key: key.value, value: value.value },
            rootPath.value,
        ),
    };
};

export const normalizeUpdateRequest = (
    raw: unknown,
): Validation<SettingsUpdateRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A settings update must be an object." };
    }
    const patch = normalizePatchObject(raw.patch);
    if (!patch.ok) return patch;
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: withRootPath<SettingsUpdateRequest>(
            { patch: patch.value },
            rootPath.value,
        ),
    };
};

export const normalizeResetRequest = (
    raw: unknown,
): Validation<SettingsResetRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A settings reset must be an object." };
    }
    const key = readOptionalKey(raw.key, "Settings key");
    if (!key.ok) return key;
    let keys: string[] | undefined;
    if (raw.keys !== undefined) {
        if (!Array.isArray(raw.keys) || raw.keys.length === 0) {
            return { ok: false, message: "Settings keys must be a non-empty array." };
        }
        const normalizedKeys: string[] = [];
        for (const item of raw.keys) {
            const normalized = readRequiredKey(item, "Settings key");
            if (!normalized.ok) return normalized;
            if (!normalizedKeys.includes(normalized.value)) {
                normalizedKeys.push(normalized.value);
            }
        }
        keys = normalizedKeys;
    }
    if (key.value === undefined && (!keys || keys.length === 0)) {
        return { ok: false, message: "A settings key is required." };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: withRootPath<SettingsResetRequest>(
            {
                ...(key.value === undefined ? {} : { key: key.value }),
                ...(keys === undefined ? {} : { keys }),
            },
            rootPath.value,
        ),
    };
};

export const normalizePreviewRequest = (
    raw: unknown,
): Validation<SettingsPreviewRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A settings preview must be an object." };
    }
    const patch = normalizePatchObject(raw.patch);
    if (!patch.ok) return patch;
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: withRootPath<SettingsPreviewRequest>(
            { patch: patch.value },
            rootPath.value,
        ),
    };
};

export const normalizeSettingsHostResult = (
    raw: unknown,
): SettingsApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The settings host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Settings operation failed.";
    const result: SettingsApiHostResult = { ok: raw.ok, message };
    if (isRecord(raw.settings)) {
        result.settings = normalizeSettings(raw.settings);
    }
    if (isRecord(raw.defaults)) {
        result.defaults = normalizeSettings(raw.defaults);
    }
    if (Object.prototype.hasOwnProperty.call(raw, "value") && raw.value !== undefined) {
        result.value = raw.value;
    }
    return result;
};

export const normalizeSettingsChangedEvent = (
    raw: unknown,
): SettingsApiChangedEvent | null => {
    if (!isRecord(raw)) return null;
    if (
        (raw.rootPath !== null && typeof raw.rootPath !== "string") ||
        !isRecord(raw.settings) ||
        !Array.isArray(raw.changedKeys) ||
        raw.changedKeys.some((key) => typeof key !== "string")
    ) {
        return null;
    }
    return {
        rootPath: raw.rootPath,
        settings: normalizeSettings(raw.settings),
        changedKeys: [...raw.changedKeys] as string[],
    };
};
