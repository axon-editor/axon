/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { OutputEntry, OutputLevel } from "@axon/output-api";
import type { OutputApiHostResult } from "../../../../../shared/output/extensionApi/outputApi";

type Validation<T> =
    | { ok: true; value: T }
    | { ok: false; message: string };

const MAX_OUTPUT_MESSAGE_LENGTH = 10_000;
const MAX_OUTPUT_LIMIT = 200;
const OUTPUT_LEVELS = new Set<OutputLevel>([
    "info",
    "success",
    "warning",
    "error",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const normalizeOutputExtensionId = (
    raw: unknown,
): Validation<string> => {
    if (typeof raw !== "string" || raw.trim().length === 0) {
        return { ok: false, message: "Extension id is required." };
    }
    return { ok: true, value: raw.trim() };
};

export const normalizeOutputAppendRequest = (
    raw: unknown,
): Validation<{ message: string; level: OutputLevel }> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "An output request must be an object." };
    }
    if (typeof raw.message !== "string" || raw.message.trim().length === 0) {
        return { ok: false, message: "Output message is required." };
    }
    if (raw.message.length > MAX_OUTPUT_MESSAGE_LENGTH) {
        return {
            ok: false,
            message: `Output message must be ${MAX_OUTPUT_MESSAGE_LENGTH} characters or fewer.`,
        };
    }
    let level: OutputLevel = "info";
    if (raw.level !== undefined && raw.level !== null) {
        if (
            typeof raw.level !== "string" ||
            !OUTPUT_LEVELS.has(raw.level as OutputLevel)
        ) {
            return {
                ok: false,
                message:
                    "Output level must be info, success, warning, or error.",
            };
        }
        level = raw.level as OutputLevel;
    }
    return { ok: true, value: { message: raw.message, level } };
};

export const normalizeOutputGetRequest = (
    raw: unknown,
): Validation<{ limit?: number }> => {
    if (raw === undefined || raw === null) return { ok: true, value: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "An output request must be an object." };
    }
    if (raw.limit === undefined || raw.limit === null) {
        return { ok: true, value: {} };
    }
    if (
        typeof raw.limit !== "number" ||
        !Number.isInteger(raw.limit) ||
        raw.limit < 1
    ) {
        return {
            ok: false,
            message: "Output limit must be a positive integer.",
        };
    }
    if (raw.limit > MAX_OUTPUT_LIMIT) {
        return {
            ok: false,
            message: `Output limit cannot exceed ${MAX_OUTPUT_LIMIT}.`,
        };
    }
    return { ok: true, value: { limit: raw.limit } };
};

const normalizeOutputEntry = (raw: unknown): OutputEntry | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "number" ||
        !Number.isFinite(raw.id) ||
        typeof raw.time !== "string" ||
        typeof raw.level !== "string" ||
        !OUTPUT_LEVELS.has(raw.level as OutputLevel) ||
        typeof raw.source !== "string" ||
        typeof raw.message !== "string"
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        time: raw.time,
        level: raw.level as OutputLevel,
        source: raw.source,
        message: raw.message,
    };
};

export const normalizeOutputHostResult = (
    raw: unknown,
): OutputApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The output host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? "Output operation completed."
              : "Output operation failed.";
    const result: OutputApiHostResult = { ok: raw.ok, message };
    if (Array.isArray(raw.entries)) {
        result.entries = raw.entries
            .map(normalizeOutputEntry)
            .filter((entry): entry is OutputEntry => entry !== undefined);
    }
    return result;
};
