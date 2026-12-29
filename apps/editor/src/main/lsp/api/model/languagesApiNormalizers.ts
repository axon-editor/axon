/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    LanguageDiagnostic,
    LanguageDiagnosticsEvent,
    LanguageLogEvent,
    LanguageServerStatus,
    LanguageToolStatus,
    LanguagesGetServersRequest,
    LanguagesRefreshDiagnosticsRequest,
    LanguagesStartRequest,
    LanguagesStopRequest,
} from "@axon/languages-api";
import type { LanguagesApiHostResult } from "../../../../shared/languages/extensionApi/languagesApi";

type Validation<T> =
    | { ok: true; request: T }
    | { ok: false; message: string };

const SERVER_STATUSES = new Set<LanguageServerStatus["status"]>([
    "starting",
    "running",
    "available",
    "missing",
    "failed",
]);
const DIAGNOSTIC_SEVERITIES = new Set<LanguageDiagnostic["severity"]>([
    "error",
    "warning",
    "info",
    "hint",
]);
const LOG_LEVELS = new Set<LanguageLogEvent["level"]>(["info", "error"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0;

const isStringArray = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((entry) => typeof entry === "string");

const readOptionalRootPath = (
    raw: unknown,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, value: undefined };
    if (!isNonEmptyString(raw)) {
        return {
            ok: false,
            message: "Languages root path must be a non-empty string.",
        };
    }
    return { ok: true, value: raw };
};

const readOptionalLanguageId = (
    raw: unknown,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, value: undefined };
    if (!isNonEmptyString(raw)) {
        return {
            ok: false,
            message: "Language id must be a non-empty string.",
        };
    }
    return { ok: true, value: raw };
};

export const normalizeLanguagesServersRequest = (
    raw: unknown,
): Validation<LanguagesGetServersRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "A languages request must be an object.",
        };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    const languageId = readOptionalLanguageId(raw.languageId);
    if (!languageId.ok) return languageId;
    return {
        ok: true,
        request: {
            ...(rootPath.value === undefined
                ? {}
                : { rootPath: rootPath.value }),
            ...(languageId.value === undefined
                ? {}
                : { languageId: languageId.value }),
        },
    };
};

export const normalizeLanguagesStartRequest = (
    raw: unknown,
): Validation<LanguagesStartRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "A language start request must be an object.",
        };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    const languageId = readOptionalLanguageId(raw.languageId);
    if (!languageId.ok) return languageId;
    return {
        ok: true,
        request: {
            ...(rootPath.value === undefined
                ? {}
                : { rootPath: rootPath.value }),
            ...(languageId.value === undefined
                ? {}
                : { languageId: languageId.value }),
        },
    };
};

const normalizeRootRequest = <
    T extends LanguagesStopRequest | LanguagesRefreshDiagnosticsRequest,
>(
    raw: unknown,
    label: string,
): Validation<T> => {
    if (raw === undefined || raw === null) {
        return { ok: true, request: {} as T };
    }
    if (!isRecord(raw)) {
        return { ok: false, message: `A ${label} request must be an object.` };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: (rootPath.value === undefined
            ? {}
            : { rootPath: rootPath.value }) as T,
    };
};

export const normalizeLanguagesStopRequest = (
    raw: unknown,
): Validation<LanguagesStopRequest> =>
    normalizeRootRequest<LanguagesStopRequest>(raw, "language stop");

export const normalizeLanguagesRefreshRequest = (
    raw: unknown,
): Validation<LanguagesRefreshDiagnosticsRequest> =>
    normalizeRootRequest<LanguagesRefreshDiagnosticsRequest>(
        raw,
        "language diagnostics refresh",
    );

const normalizeServerStatus = (
    raw: unknown,
): LanguageServerStatus | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        !isNonEmptyString(raw.id) ||
        typeof raw.label !== "string" ||
        !isStringArray(raw.languages) ||
        typeof raw.status !== "string" ||
        !SERVER_STATUSES.has(raw.status as LanguageServerStatus["status"]) ||
        typeof raw.available !== "boolean" ||
        typeof raw.relevant !== "boolean" ||
        typeof raw.running !== "boolean" ||
        typeof raw.startable !== "boolean" ||
        typeof raw.bundled !== "boolean" ||
        typeof raw.command !== "string" ||
        typeof raw.detail !== "string" ||
        typeof raw.installHint !== "string" ||
        (raw.runtimeHint !== undefined && typeof raw.runtimeHint !== "string") ||
        (raw.runtimeRequirement !== undefined &&
            typeof raw.runtimeRequirement !== "string") ||
        (raw.lastError !== undefined && typeof raw.lastError !== "string")
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        label: raw.label,
        languages: [...raw.languages],
        status: raw.status as LanguageServerStatus["status"],
        available: raw.available,
        relevant: raw.relevant,
        running: raw.running,
        startable: raw.startable,
        bundled: raw.bundled,
        command: raw.command,
        detail: raw.detail,
        installHint: raw.installHint,
        ...(raw.runtimeHint === undefined
            ? {}
            : { runtimeHint: raw.runtimeHint }),
        ...(raw.runtimeRequirement === undefined
            ? {}
            : { runtimeRequirement: raw.runtimeRequirement }),
        ...(raw.lastError === undefined
            ? {}
            : { lastError: raw.lastError }),
    };
};

const normalizeToolStatus = (raw: unknown): LanguageToolStatus | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        !isNonEmptyString(raw.id) ||
        typeof raw.label !== "string" ||
        !isStringArray(raw.languages) ||
        typeof raw.installed !== "boolean" ||
        typeof raw.supported !== "boolean" ||
        typeof raw.updateAvailable !== "boolean" ||
        !isStringArray(raw.requiredBy) ||
        !isStringArray(raw.missingDependencies) ||
        typeof raw.detail !== "string" ||
        (raw.version !== undefined && typeof raw.version !== "string") ||
        (raw.catalogVersion !== undefined &&
            typeof raw.catalogVersion !== "string") ||
        (raw.size !== undefined &&
            (typeof raw.size !== "number" || !Number.isFinite(raw.size)))
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        label: raw.label,
        languages: [...raw.languages],
        installed: raw.installed,
        supported: raw.supported,
        ...(raw.version === undefined ? {} : { version: raw.version }),
        ...(raw.catalogVersion === undefined
            ? {}
            : { catalogVersion: raw.catalogVersion }),
        updateAvailable: raw.updateAvailable,
        requiredBy: [...raw.requiredBy],
        missingDependencies: [...raw.missingDependencies],
        ...(raw.size === undefined ? {} : { size: raw.size }),
        detail: raw.detail,
    };
};

const normalizeDiagnostic = (
    raw: unknown,
): LanguageDiagnostic | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        typeof raw.path !== "string" ||
        typeof raw.message !== "string" ||
        typeof raw.line !== "number" ||
        !Number.isFinite(raw.line) ||
        typeof raw.column !== "number" ||
        !Number.isFinite(raw.column) ||
        (raw.endLine !== undefined &&
            (typeof raw.endLine !== "number" ||
                !Number.isFinite(raw.endLine))) ||
        (raw.endColumn !== undefined &&
            (typeof raw.endColumn !== "number" ||
                !Number.isFinite(raw.endColumn))) ||
        (raw.code !== undefined &&
            typeof raw.code !== "string" &&
            typeof raw.code !== "number") ||
        typeof raw.severity !== "string" ||
        !DIAGNOSTIC_SEVERITIES.has(
            raw.severity as LanguageDiagnostic["severity"],
        ) ||
        (raw.source !== null && typeof raw.source !== "string")
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        path: raw.path,
        message: raw.message,
        line: raw.line,
        column: raw.column,
        ...(raw.endLine === undefined ? {} : { endLine: raw.endLine }),
        ...(raw.endColumn === undefined ? {} : { endColumn: raw.endColumn }),
        ...(raw.code === undefined ? {} : { code: raw.code }),
        severity: raw.severity as LanguageDiagnostic["severity"],
        source: raw.source,
    };
};

export const normalizeLanguageDiagnosticsEvent = (
    raw: unknown,
): LanguageDiagnosticsEvent | null => {
    if (!isRecord(raw)) return null;
    if (
        !isNonEmptyString(raw.rootPath) ||
        !isNonEmptyString(raw.filePath) ||
        !isNonEmptyString(raw.serverId) ||
        !Array.isArray(raw.diagnostics)
    ) {
        return null;
    }
    return {
        rootPath: raw.rootPath,
        filePath: raw.filePath,
        serverId: raw.serverId,
        diagnostics: raw.diagnostics
            .map(normalizeDiagnostic)
            .filter(
                (diagnostic): diagnostic is LanguageDiagnostic =>
                    diagnostic !== undefined,
            ),
    };
};

export const normalizeLanguageLogEvent = (
    raw: unknown,
): LanguageLogEvent | null => {
    if (!isRecord(raw)) return null;
    if (
        !isNonEmptyString(raw.rootPath) ||
        !isNonEmptyString(raw.serverId) ||
        typeof raw.level !== "string" ||
        !LOG_LEVELS.has(raw.level as LanguageLogEvent["level"]) ||
        typeof raw.message !== "string"
    ) {
        return null;
    }
    return {
        rootPath: raw.rootPath,
        serverId: raw.serverId,
        level: raw.level as LanguageLogEvent["level"],
        message: raw.message,
    };
};

export const normalizeLanguagesHostResult = (
    raw: unknown,
): LanguagesApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The languages host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Languages operation failed.";
    const result: LanguagesApiHostResult = { ok: raw.ok, message };
    if (Array.isArray(raw.servers)) {
        result.servers = raw.servers
            .map(normalizeServerStatus)
            .filter(
                (server): server is LanguageServerStatus =>
                    server !== undefined,
            );
    }
    if (isStringArray(raw.serverIds)) {
        result.serverIds = [...raw.serverIds];
    }
    if (Array.isArray(raw.tools)) {
        result.tools = raw.tools
            .map(normalizeToolStatus)
            .filter(
                (tool): tool is LanguageToolStatus => tool !== undefined,
            );
    }
    return result;
};
