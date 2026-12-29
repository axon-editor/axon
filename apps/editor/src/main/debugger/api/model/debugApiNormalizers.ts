/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    DebugBreakpoint,
    DebugClientEvent,
    DebugConsoleEntry,
    DebugRequest,
    DebugSessionSnapshot,
    DebugSessionState,
    DebugSourceBreakpoint,
    DebugStackFrame,
    DebugStartRequest,
    DebugStopRequest,
    DebugThread,
    DebugVariable,
    DebuggerAdapterId,
    DebuggerAdapterState,
    DebuggerAdapterStatus,
} from "@axon/debug-api";
import type { DebugApiHostResult } from "../../../../shared/debug/extensionApi/debugApi";

type Validation<T> =
    | { ok: true; request: T }
    | { ok: false; message: string };

const ADAPTER_IDS = new Set<DebuggerAdapterId>([
    "node",
    "go",
    "python",
    "cpp",
    "rust",
]);
const ADAPTER_STATES = new Set<DebuggerAdapterState>([
    "installed",
    "available",
    "missing",
    "unsupported",
]);
const SESSION_STATES = new Set<DebugSessionState>([
    "starting",
    "running",
    "stopped",
    "terminated",
    "error",
]);
const START_MODES = new Set(["debug", "test", "exec"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0;

const isFiniteNumber = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value);

const readOptionalRootPath = (
    raw: unknown,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, value: undefined };
    if (!isNonEmptyString(raw)) {
        return {
            ok: false,
            message: "Debug root path must be a non-empty string.",
        };
    }
    return { ok: true, value: raw };
};

const readBreakpoint = (raw: unknown): DebugSourceBreakpoint | null => {
    if (!isRecord(raw)) return null;
    if (!isNonEmptyString(raw.filePath)) return null;
    if (
        typeof raw.lineNumber !== "number" ||
        !Number.isInteger(raw.lineNumber) ||
        raw.lineNumber <= 0
    ) {
        return null;
    }
    if (
        raw.column !== undefined &&
        (typeof raw.column !== "number" ||
            !Number.isInteger(raw.column) ||
            raw.column <= 0)
    ) {
        return null;
    }
    return {
        filePath: raw.filePath,
        lineNumber: raw.lineNumber,
        ...(raw.column === undefined ? {} : { column: raw.column }),
    };
};

export const normalizeDebugStartRequest = (
    raw: unknown,
): Validation<DebugStartRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A debug start request must be an object." };
    }
    if (
        typeof raw.adapterId !== "string" ||
        !ADAPTER_IDS.has(raw.adapterId as DebuggerAdapterId)
    ) {
        return { ok: false, message: "Unsupported debugger adapter." };
    }
    if (!isNonEmptyString(raw.program)) {
        return { ok: false, message: "Debug program is required." };
    }
    if (!isNonEmptyString(raw.cwd)) {
        return { ok: false, message: "Debug cwd is required." };
    }
    if (
        !Array.isArray(raw.args) ||
        !raw.args.every((value) => typeof value === "string")
    ) {
        return {
            ok: false,
            message: "Debug args must be an array of strings.",
        };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    if (
        raw.mode !== undefined &&
        (typeof raw.mode !== "string" || !START_MODES.has(raw.mode))
    ) {
        return {
            ok: false,
            message: "Debug mode must be debug, test, or exec.",
        };
    }
    if (raw.buildFlags !== undefined && typeof raw.buildFlags !== "string") {
        return { ok: false, message: "Debug build flags must be a string." };
    }
    if (raw.stopOnEntry !== undefined && typeof raw.stopOnEntry !== "boolean") {
        return {
            ok: false,
            message: "Debug stopOnEntry must be a boolean.",
        };
    }
    let env: Record<string, string> | undefined;
    if (raw.env !== undefined) {
        if (
            !isRecord(raw.env) ||
            !Object.values(raw.env).every((value) => typeof value === "string")
        ) {
            return {
                ok: false,
                message: "Debug env must be an object of strings.",
            };
        }
        env = { ...(raw.env as Record<string, string>) };
    }
    let breakpoints: DebugSourceBreakpoint[] | undefined;
    if (raw.breakpoints !== undefined) {
        if (!Array.isArray(raw.breakpoints)) {
            return {
                ok: false,
                message: "Debug breakpoints must be an array.",
            };
        }
        const normalized = raw.breakpoints.map(readBreakpoint);
        if (normalized.some((breakpoint) => breakpoint === null)) {
            return {
                ok: false,
                message: "Debug breakpoints must contain valid file paths and lines.",
            };
        }
        breakpoints = normalized as DebugSourceBreakpoint[];
    }
    return {
        ok: true,
        request: {
            adapterId: raw.adapterId as DebuggerAdapterId,
            program: raw.program,
            cwd: raw.cwd,
            args: [...raw.args],
            ...(rootPath.value === undefined
                ? {}
                : { rootPath: rootPath.value }),
            ...(raw.mode === undefined
                ? {}
                : { mode: raw.mode as DebugStartRequest["mode"] }),
            ...(raw.buildFlags === undefined
                ? {}
                : { buildFlags: raw.buildFlags as string }),
            ...(env === undefined ? {} : { env }),
            ...(raw.stopOnEntry === undefined
                ? {}
                : { stopOnEntry: raw.stopOnEntry as boolean }),
            ...(breakpoints === undefined ? {} : { breakpoints }),
        },
    };
};

export const normalizeDebugRequest = (
    raw: unknown,
): Validation<DebugRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A debug request must be an object." };
    }
    if (!isNonEmptyString(raw.sessionId)) {
        return { ok: false, message: "Debug session id is required." };
    }
    if (!isNonEmptyString(raw.command)) {
        return { ok: false, message: "Debug command is required." };
    }
    if (raw.arguments !== undefined && !isRecord(raw.arguments)) {
        return {
            ok: false,
            message: "Debug command arguments must be an object.",
        };
    }
    return {
        ok: true,
        request: {
            sessionId: raw.sessionId,
            command: raw.command,
            ...(raw.arguments === undefined
                ? {}
                : {
                      arguments: {
                          ...(raw.arguments as Record<string, unknown>),
                      },
                  }),
        },
    };
};

export const normalizeDebugStopRequest = (
    raw: unknown,
): Validation<DebugStopRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A debug stop request must be an object." };
    }
    if (!isNonEmptyString(raw.sessionId)) {
        return { ok: false, message: "Debug session id is required." };
    }
    return { ok: true, request: { sessionId: raw.sessionId } };
};

const normalizeAdapterStatus = (
    raw: unknown,
): DebuggerAdapterStatus | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        !ADAPTER_IDS.has(raw.id as DebuggerAdapterId) ||
        typeof raw.state !== "string" ||
        !ADAPTER_STATES.has(raw.state as DebuggerAdapterState) ||
        typeof raw.label !== "string" ||
        typeof raw.detail !== "string" ||
        (raw.version !== null && typeof raw.version !== "string")
    ) {
        return undefined;
    }
    return {
        id: raw.id as DebuggerAdapterId,
        label: raw.label,
        state: raw.state as DebuggerAdapterState,
        version: raw.version,
        detail: raw.detail,
    };
};

const normalizeThread = (raw: unknown): DebugThread | undefined => {
    if (!isRecord(raw)) return undefined;
    if (typeof raw.id !== "number" || typeof raw.name !== "string") {
        return undefined;
    }
    return { id: raw.id, name: raw.name };
};

const normalizeStackFrame = (raw: unknown): DebugStackFrame | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "number" ||
        typeof raw.name !== "string" ||
        (raw.filePath !== null && typeof raw.filePath !== "string") ||
        (raw.lineNumber !== null && typeof raw.lineNumber !== "number")
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        name: raw.name,
        filePath: raw.filePath,
        lineNumber: raw.lineNumber,
    };
};

const normalizeVariable = (raw: unknown): DebugVariable | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.name !== "string" ||
        typeof raw.value !== "string" ||
        typeof raw.variablesReference !== "number"
    ) {
        return undefined;
    }
    return {
        name: raw.name,
        value: raw.value,
        variablesReference: raw.variablesReference,
    };
};

const normalizeBreakpoint = (raw: unknown): DebugBreakpoint | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        (raw.id !== null && typeof raw.id !== "number") ||
        typeof raw.verified !== "boolean" ||
        typeof raw.filePath !== "string" ||
        typeof raw.lineNumber !== "number" ||
        (raw.message !== null && typeof raw.message !== "string")
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        verified: raw.verified,
        filePath: raw.filePath,
        lineNumber: raw.lineNumber,
        message: raw.message,
    };
};

const normalizeConsoleEntry = (raw: unknown): DebugConsoleEntry | undefined => {
    if (!isRecord(raw)) return undefined;
    if (typeof raw.category !== "string" || typeof raw.output !== "string") {
        return undefined;
    }
    return { category: raw.category, output: raw.output };
};

const normalizeSnapshot = (
    raw: unknown,
): DebugSessionSnapshot | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.sessionId !== "string" ||
        typeof raw.adapterId !== "string" ||
        !ADAPTER_IDS.has(raw.adapterId as DebuggerAdapterId) ||
        typeof raw.state !== "string" ||
        !SESSION_STATES.has(raw.state as DebugSessionState) ||
        !Array.isArray(raw.threads) ||
        !Array.isArray(raw.stackFrames) ||
        !Array.isArray(raw.variables) ||
        !Array.isArray(raw.breakpoints) ||
        !Array.isArray(raw.console) ||
        (raw.currentThreadId !== null &&
            !isFiniteNumber(raw.currentThreadId)) ||
        (raw.currentFrameId !== null && !isFiniteNumber(raw.currentFrameId)) ||
        (raw.error !== null && typeof raw.error !== "string")
    ) {
        return undefined;
    }
    return {
        sessionId: raw.sessionId,
        adapterId: raw.adapterId as DebuggerAdapterId,
        state: raw.state as DebugSessionState,
        threads: raw.threads
            .map(normalizeThread)
            .filter((thread): thread is DebugThread => thread !== undefined),
        stackFrames: raw.stackFrames
            .map(normalizeStackFrame)
            .filter(
                (frame): frame is DebugStackFrame => frame !== undefined,
            ),
        variables: raw.variables
            .map(normalizeVariable)
            .filter(
                (variable): variable is DebugVariable => variable !== undefined,
            ),
        breakpoints: raw.breakpoints
            .map(normalizeBreakpoint)
            .filter(
                (breakpoint): breakpoint is DebugBreakpoint =>
                    breakpoint !== undefined,
            ),
        currentThreadId: raw.currentThreadId,
        currentFrameId: raw.currentFrameId,
        console: raw.console
            .map(normalizeConsoleEntry)
            .filter(
                (entry): entry is DebugConsoleEntry => entry !== undefined,
            ),
        error: raw.error,
    };
};

export const normalizeDebugClientEvent = (
    raw: unknown,
): DebugClientEvent | null => {
    if (!isRecord(raw)) return null;
    if (raw.type === "snapshot") {
        const snapshot = normalizeSnapshot(raw.snapshot);
        return snapshot ? { type: "snapshot", snapshot } : null;
    }
    if (raw.type === "closed" && isNonEmptyString(raw.sessionId)) {
        return { type: "closed", sessionId: raw.sessionId };
    }
    return null;
};

export const normalizeDebugRequestResult = (
    raw: unknown,
):
    | { ok: true; body?: Record<string, unknown> }
    | { ok: false; message: string } => {
    if (!isRecord(raw) || typeof raw.success !== "boolean") {
        return { ok: false, message: "Debugger returned an invalid response." };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.success
              ? "Debugger request completed."
              : "Debugger request failed.";
    if (!raw.success) return { ok: false, message };
    const body = isRecord(raw.body) ? { ...raw.body } : undefined;
    return body ? { ok: true, body } : { ok: true };
};

export const normalizeDebugHostResult = (
    raw: unknown,
): DebugApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The debug host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Debug operation failed.";
    const result: DebugApiHostResult = { ok: raw.ok, message };
    if (Array.isArray(raw.adapters)) {
        result.adapters = raw.adapters
            .map(normalizeAdapterStatus)
            .filter(
                (adapter): adapter is DebuggerAdapterStatus =>
                    adapter !== undefined,
            );
    }
    if (raw.snapshot === null || raw.snapshot !== undefined) {
        const snapshot = normalizeSnapshot(raw.snapshot);
        if (snapshot) result.snapshot = snapshot;
        else if (raw.snapshot === null) result.snapshot = null;
    }
    if (isRecord(raw.body)) result.body = { ...raw.body };
    return result;
};
