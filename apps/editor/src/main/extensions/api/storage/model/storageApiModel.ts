/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { StorageScope } from "@axon/storage-api";

type Validation<T> =
    | { ok: true; value: T }
    | { ok: false; message: string };

const MAX_STORAGE_KEY_LENGTH = 256;
const MAX_STORAGE_VALUE_BYTES = 1024 * 1024;
const MAX_STORAGE_VALUE_DEPTH = 100;
const STORAGE_DOCUMENT_VERSION = 1;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const normalizeStorageScope = (raw: unknown): Validation<StorageScope> => {
    if (raw === undefined || raw === null) {
        return { ok: true, value: "global" };
    }
    if (raw === "global" || raw === "workspace") {
        return { ok: true, value: raw };
    }
    return {
        ok: false,
        message: "Storage scope must be global or workspace.",
    };
};

export const validateStorageKey = (raw: unknown): Validation<string> => {
    if (typeof raw !== "string" || raw.trim().length === 0) {
        return { ok: false, message: "Storage key is required." };
    }
    if (raw.length > MAX_STORAGE_KEY_LENGTH) {
        return {
            ok: false,
            message: `Storage key must be ${MAX_STORAGE_KEY_LENGTH} characters or fewer.`,
        };
    }
    if (raw.includes("\0")) {
        return {
            ok: false,
            message: "Storage key cannot contain null characters.",
        };
    }
    return { ok: true, value: raw };
};

const validateJsonNode = (
    value: unknown,
    seen: Set<object>,
    depth: number,
): string | null => {
    if (depth > MAX_STORAGE_VALUE_DEPTH) {
        return `Storage values cannot be nested more than ${MAX_STORAGE_VALUE_DEPTH} levels.`;
    }
    if (value === null || typeof value === "boolean" || typeof value === "string") {
        return null;
    }
    if (typeof value === "number") {
        return Number.isFinite(value)
            ? null
            : "Storage numbers must be finite.";
    }
    if (typeof value !== "object") {
        return "Storage value must be JSON-compatible.";
    }
    if (seen.has(value)) {
        return "Storage values cannot contain circular references.";
    }
    const prototype = Object.getPrototypeOf(value);
    if (
        !Array.isArray(value) &&
        prototype !== Object.prototype &&
        prototype !== null
    ) {
        return "Storage value must be JSON-compatible.";
    }
    seen.add(value);
    try {
        if (Array.isArray(value)) {
            for (const entry of value) {
                const failure = validateJsonNode(entry, seen, depth + 1);
                if (failure) return failure;
            }
            return null;
        }
        for (const entry of Object.values(value)) {
            const failure = validateJsonNode(entry, seen, depth + 1);
            if (failure) return failure;
        }
        return null;
    } finally {
        seen.delete(value);
    }
};

export const validateStorageValue = (value: unknown): Validation<unknown> => {
    if (value === undefined) {
        return { ok: false, message: "Storage value is required." };
    }
    let invalidMessage: string | null;
    try {
        invalidMessage = validateJsonNode(value, new Set(), 0);
    } catch {
        return { ok: false, message: "Storage value must be JSON-compatible." };
    }
    if (invalidMessage) {
        return { ok: false, message: invalidMessage };
    }
    let serialized: string;
    try {
        serialized = JSON.stringify(value);
    } catch {
        return { ok: false, message: "Storage value must be JSON-compatible." };
    }
    if (Buffer.byteLength(serialized, "utf8") > MAX_STORAGE_VALUE_BYTES) {
        return {
            ok: false,
            message: "Storage value exceeds the 1 MiB limit.",
        };
    }
    return { ok: true, value };
};

export interface NormalizedStorageGetRequest {
    key: string;
    scope: StorageScope;
}

export interface NormalizedStorageSetRequest extends NormalizedStorageGetRequest {
    value: unknown;
}

export interface NormalizedStorageScopeRequest {
    scope: StorageScope;
}

export const normalizeStorageGetRequest = (
    raw: unknown,
): Validation<NormalizedStorageGetRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A storage request must be an object." };
    }
    const key = validateStorageKey(raw.key);
    if (!key.ok) return key;
    const scope = normalizeStorageScope(raw.scope);
    if (!scope.ok) return scope;
    return { ok: true, value: { key: key.value, scope: scope.value } };
};

export const normalizeStorageSetRequest = (
    raw: unknown,
): Validation<NormalizedStorageSetRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A storage request must be an object." };
    }
    const key = validateStorageKey(raw.key);
    if (!key.ok) return key;
    const scope = normalizeStorageScope(raw.scope);
    if (!scope.ok) return scope;
    const value = validateStorageValue(raw.value);
    if (!value.ok) return value;
    return {
        ok: true,
        value: { key: key.value, scope: scope.value, value: value.value },
    };
};

export const normalizeStorageDeleteRequest = (
    raw: unknown,
): Validation<NormalizedStorageGetRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A storage request must be an object." };
    }
    const key = validateStorageKey(raw.key);
    if (!key.ok) return key;
    const scope = normalizeStorageScope(raw.scope);
    if (!scope.ok) return scope;
    return { ok: true, value: { key: key.value, scope: scope.value } };
};

export const normalizeStorageScopeRequest = (
    raw: unknown,
): Validation<NormalizedStorageScopeRequest> => {
    if (raw === undefined || raw === null) {
        return { ok: true, value: { scope: "global" } };
    }
    if (!isRecord(raw)) {
        return { ok: false, message: "A storage request must be an object." };
    }
    const scope = normalizeStorageScope(raw.scope);
    if (!scope.ok) return scope;
    return { ok: true, value: { scope: scope.value } };
};

export const getSafeExtensionStorageFolder = (extensionId: string) => {
    const sanitized = extensionId.replace(/[^a-z0-9._-]/gi, "-");
    if (sanitized === "." || sanitized === ".." || sanitized === "") {
        return sanitized.replace(/\./g, "_") || "_";
    }
    return sanitized;
};

export interface ParsedStorageDocument {
    entries: Map<string, unknown>;
}

export const parseStorageDocument = (
    raw: string,
): { ok: true; document: ParsedStorageDocument } | { ok: false; message: string } => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return {
            ok: false,
            message: "The extension storage file is not valid JSON.",
        };
    }
    if (
        !isRecord(parsed) ||
        parsed.version !== STORAGE_DOCUMENT_VERSION ||
        !Array.isArray(parsed.entries)
    ) {
        return {
            ok: false,
            message: "The extension storage file is invalid.",
        };
    }
    const entries = new Map<string, unknown>();
    for (const entry of parsed.entries) {
        if (!Array.isArray(entry) || entry.length !== 2) {
            return {
                ok: false,
                message: "The extension storage file is invalid.",
            };
        }
        const [key, value] = entry;
        const validKey = validateStorageKey(key);
        if (!validKey.ok || entries.has(validKey.value)) {
            return {
                ok: false,
                message: "The extension storage file is invalid.",
            };
        }
        const validValue = validateStorageValue(value);
        if (!validValue.ok) {
            return {
                ok: false,
                message: "The extension storage file is invalid.",
            };
        }
        entries.set(validKey.value, value);
    }
    return { ok: true, document: { entries } };
};

export const serializeStorageDocument = (entries: Map<string, unknown>) =>
    JSON.stringify({
        version: STORAGE_DOCUMENT_VERSION,
        entries: [...entries.entries()],
    });
