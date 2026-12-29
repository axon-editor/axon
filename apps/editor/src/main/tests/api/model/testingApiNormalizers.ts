/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    TestDiscoveryResult,
    TestFinishedEvent,
    TestItem,
    TestOutputEvent,
    TestProvider,
    TestProviderKind,
    TestRunRequest,
    TestRunStatus,
    TestStopRequest,
} from "@axon/testing-api";
import type { TestingApiHostResult } from "../../../../shared/testing/extensionApi/testingApi";

type Validation<T> =
    | { ok: true; request: T }
    | { ok: false; message: string };

const PROVIDER_KINDS = new Set<TestProviderKind>([
    "npm",
    "go",
    "pytest",
    "django",
    "cargo",
]);
const ITEM_KINDS = new Set<TestItem["kind"]>([
    "suite",
    "file",
    "package",
    "script",
]);
const OUTPUT_STREAMS = new Set<TestOutputEvent["stream"]>([
    "stdout",
    "stderr",
    "system",
]);
const RUN_STATUSES = new Set<TestFinishedEvent["status"]>([
    "passed",
    "failed",
    "stopped",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const readOptionalRootPath = (
    raw: unknown,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, value: undefined };
    if (typeof raw !== "string" || raw.trim() === "") {
        return {
            ok: false,
            message: "Testing root path must be a non-empty string.",
        };
    }
    return { ok: true, value: raw.trim() };
};

export const normalizeTestingDiscoverRequest = (
    raw: unknown,
): Validation<{ rootPath?: string }> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A testing request must be an object." };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request:
            rootPath.value === undefined ? {} : { rootPath: rootPath.value },
    };
};

export const normalizeTestingRunRequest = (
    raw: unknown,
): Validation<TestRunRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A test run request must be an object." };
    }
    if (typeof raw.providerId !== "string" || raw.providerId.trim() === "") {
        return { ok: false, message: "Test provider id is required." };
    }
    const rootPath = readOptionalRootPath(raw.rootPath);
    if (!rootPath.ok) return rootPath;
    let targetId: string | null | undefined;
    if (raw.targetId === undefined) {
        targetId = undefined;
    } else if (raw.targetId === null) {
        targetId = null;
    } else if (
        typeof raw.targetId === "string" &&
        raw.targetId.trim() !== ""
    ) {
        targetId = raw.targetId.trim();
    } else {
        return {
            ok: false,
            message: "Test target id must be a non-empty string or null.",
        };
    }
    return {
        ok: true,
        request: {
            providerId: raw.providerId.trim(),
            ...(targetId === undefined ? {} : { targetId }),
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

export const normalizeTestingStopRequest = (
    raw: unknown,
): Validation<TestStopRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A test stop request must be an object." };
    }
    if (raw.runId === undefined || raw.runId === null) {
        return { ok: true, request: {} };
    }
    if (typeof raw.runId !== "string" || raw.runId.trim() === "") {
        return { ok: false, message: "Test run id cannot be empty." };
    }
    return { ok: true, request: { runId: raw.runId.trim() } };
};

export const normalizeTestOutputEvent = (
    raw: unknown,
): TestOutputEvent | null => {
    if (!isRecord(raw)) return null;
    if (
        typeof raw.runId !== "string" ||
        typeof raw.providerId !== "string" ||
        typeof raw.label !== "string" ||
        typeof raw.rootPath !== "string" ||
        typeof raw.stream !== "string" ||
        !OUTPUT_STREAMS.has(raw.stream as TestOutputEvent["stream"]) ||
        typeof raw.line !== "string"
    ) {
        return null;
    }
    return {
        runId: raw.runId,
        providerId: raw.providerId,
        label: raw.label,
        rootPath: raw.rootPath,
        stream: raw.stream as TestOutputEvent["stream"],
        line: raw.line,
    };
};

export const normalizeTestFinishedEvent = (
    raw: unknown,
): TestFinishedEvent | null => {
    if (!isRecord(raw)) return null;
    if (
        typeof raw.runId !== "string" ||
        typeof raw.providerId !== "string" ||
        typeof raw.label !== "string" ||
        typeof raw.rootPath !== "string" ||
        (raw.exitCode !== null &&
            (typeof raw.exitCode !== "number" ||
                !Number.isInteger(raw.exitCode))) ||
        (raw.signal !== null && typeof raw.signal !== "string") ||
        typeof raw.durationMs !== "number" ||
        !Number.isFinite(raw.durationMs) ||
        typeof raw.status !== "string" ||
        !RUN_STATUSES.has(raw.status as TestFinishedEvent["status"])
    ) {
        return null;
    }
    return {
        runId: raw.runId,
        providerId: raw.providerId,
        label: raw.label,
        rootPath: raw.rootPath,
        exitCode: raw.exitCode,
        signal: raw.signal,
        durationMs: raw.durationMs,
        status: raw.status as Exclude<TestRunStatus, "queued" | "running">,
    };
};

const normalizeProvider = (raw: unknown): TestProvider | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        typeof raw.kind !== "string" ||
        !PROVIDER_KINDS.has(raw.kind as TestProviderKind) ||
        typeof raw.label !== "string" ||
        typeof raw.detail !== "string" ||
        typeof raw.rootPath !== "string"
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        kind: raw.kind as TestProviderKind,
        label: raw.label,
        detail: raw.detail,
        rootPath: raw.rootPath,
        ...(typeof raw.scriptName === "string"
            ? { scriptName: raw.scriptName }
            : {}),
        ...(typeof raw.pythonPath === "string"
            ? { pythonPath: raw.pythonPath }
            : {}),
    };
};

const normalizeItem = (raw: unknown): TestItem | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        typeof raw.providerId !== "string" ||
        typeof raw.label !== "string" ||
        typeof raw.detail !== "string" ||
        (raw.path !== null && typeof raw.path !== "string") ||
        typeof raw.kind !== "string" ||
        !ITEM_KINDS.has(raw.kind as TestItem["kind"])
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        providerId: raw.providerId,
        label: raw.label,
        detail: raw.detail,
        path: raw.path,
        kind: raw.kind as TestItem["kind"],
    };
};

const normalizeDiscovery = (raw: unknown): TestDiscoveryResult | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.ok !== "boolean" ||
        typeof raw.message !== "string" ||
        !Array.isArray(raw.providers) ||
        !Array.isArray(raw.items)
    ) {
        return undefined;
    }
    return {
        ok: raw.ok,
        message: raw.message,
        providers: raw.providers
            .map(normalizeProvider)
            .filter((provider): provider is TestProvider => provider !== undefined),
        items: raw.items
            .map(normalizeItem)
            .filter((item): item is TestItem => item !== undefined),
    };
};

export const normalizeTestingHostResult = (
    raw: unknown,
): TestingApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The testing host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Testing operation failed.";
    const result: TestingApiHostResult = { ok: raw.ok, message };
    const discovery = normalizeDiscovery(raw.discovery);
    if (discovery) result.discovery = discovery;
    if (isRecord(raw.run)) {
        if (
            (raw.run.runId === null || typeof raw.run.runId === "string") &&
            (raw.run.provider === null ||
                normalizeProvider(raw.run.provider) !== undefined)
        ) {
            result.run = {
                runId: raw.run.runId,
                provider:
                    raw.run.provider === null
                        ? null
                        : normalizeProvider(raw.run.provider)!,
                ...(typeof raw.run.label === "string"
                    ? { label: raw.run.label }
                    : {}),
                ...(raw.run.targetId === null ||
                typeof raw.run.targetId === "string"
                    ? { targetId: raw.run.targetId }
                    : {}),
            };
        }
    }
    if (
        typeof raw.stopped === "number" &&
        Number.isFinite(raw.stopped)
    ) {
        result.stopped = raw.stopped;
    }
    return result;
};
