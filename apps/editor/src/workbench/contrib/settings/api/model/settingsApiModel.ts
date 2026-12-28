/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    AxonSettings,
    SettingsPatch,
    SettingsResetRequest,
} from "@axon/settings-api";
import {
    isAbsoluteTabPath,
    isVirtualTabUri,
} from "@axon-editor/shared/tabs/paths";

export interface SettingsWorkspaceRoot {
    path: string;
}

interface ResolvedRoot {
    ok: true;
    path: string | null;
}

interface RootFailure {
    ok: false;
    message: string;
}

export type SettingsRootResolution = ResolvedRoot | RootFailure;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;

const normalizePath = (value: string) =>
    value.replaceAll("\\", "/").replace(/\/+$/, "");

const hasParentTraversal = (value: string) =>
    value
        .replaceAll("\\", "/")
        .split("/")
        .some((segment) => segment === "..");

const getOpenRootPaths = (
    activeRootPath: string | null,
    workspaceRoots: SettingsWorkspaceRoot[],
) => {
    if (workspaceRoots.length > 0) {
        return workspaceRoots.map((root) => root.path);
    }
    return activeRootPath ? [activeRootPath] : [];
};

export const resolveSettingsRoot = (
    rawRootPath: string | null | undefined,
    activeRootPath: string | null,
    workspaceRoots: SettingsWorkspaceRoot[],
): SettingsRootResolution => {
    if (rawRootPath === null) return { ok: true, path: null };
    if (rawRootPath !== undefined && isVirtualTabUri(rawRootPath)) {
        return { ok: false, message: "Settings root must be a filesystem path." };
    }
    if (rawRootPath !== undefined && hasParentTraversal(rawRootPath)) {
        return {
            ok: false,
            message: "Settings paths cannot contain parent directory segments.",
        };
    }
    if (rawRootPath === undefined) {
        if (!activeRootPath) return { ok: true, path: null };
        const rootPaths = getOpenRootPaths(activeRootPath, workspaceRoots);
        const normalizedActive = normalizePath(activeRootPath);
        const matched = rootPaths.find(
            (rootPath) => normalizePath(rootPath) === normalizedActive,
        );
        return matched
            ? { ok: true, path: matched }
            : { ok: false, message: "The active workspace root is not open." };
    }
    if (!isAbsoluteTabPath(rawRootPath) && !activeRootPath) {
        return { ok: false, message: "Open a workspace first." };
    }
    const resolvedPath = isAbsoluteTabPath(rawRootPath)
        ? rawRootPath
        : `${activeRootPath!.replace(/[\\/]$/, "")}/${rawRootPath}`;
    const normalized = normalizePath(resolvedPath);
    const matchedRoot = getOpenRootPaths(activeRootPath, workspaceRoots).find(
        (rootPath) => normalizePath(rootPath) === normalized,
    );
    if (!matchedRoot) {
        return {
            ok: false,
            message: "The requested root is not an open workspace root.",
        };
    }
    return { ok: true, path: matchedRoot };
};

export const readSettingsPath = (
    settings: unknown,
    key: string,
): { found: boolean; value: unknown } => {
    let current: unknown = settings;
    for (const segment of key.split(".")) {
        if (Array.isArray(current)) {
            const index = Number(segment);
            if (
                !Number.isInteger(index) ||
                index < 0 ||
                index >= current.length
            ) {
                return { found: false, value: undefined };
            }
            current = current[index];
            continue;
        }
        if (
            !isPlainObject(current) ||
            !Object.prototype.hasOwnProperty.call(current, segment)
        ) {
            return { found: false, value: undefined };
        }
        current = current[segment];
    }
    return { found: true, value: current };
};

const setNestedValue = (
    source: unknown,
    segments: string[],
    value: unknown,
    index = 0,
): unknown => {
    if (index === segments.length) return value;
    const segment = segments[index];
    if (Array.isArray(source)) {
        const arrayIndex = Number(segment);
        const next = [...source];
        next[arrayIndex] = setNestedValue(
            source[arrayIndex],
            segments,
            value,
            index + 1,
        );
        return next;
    }
    const record = isPlainObject(source) ? source : {};
    return {
        ...record,
        [segment]: setNestedValue(record[segment], segments, value, index + 1),
    };
};

export const setSettingsPath = (
    settings: AxonSettings,
    key: string,
    value: unknown,
): AxonSettings =>
    setNestedValue(settings, key.split("."), value) as AxonSettings;

const mergePatchInto = (
    base: Record<string, unknown>,
    patch: Record<string, unknown>,
): Record<string, unknown> => {
    const result: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(patch)) {
        const existing = base[key];
        result[key] =
            isPlainObject(value) && isPlainObject(existing)
                ? mergePatchInto(existing, value)
                : value;
    }
    return result;
};

export const applySettingsPatch = (
    settings: AxonSettings,
    patch: SettingsPatch,
): AxonSettings =>
    mergePatchInto(
        settings as unknown as Record<string, unknown>,
        patch as unknown as Record<string, unknown>,
    ) as unknown as AxonSettings;

export const findUnknownPatchKey = (
    base: unknown,
    patch: unknown,
    prefix = "",
): string | null => {
    if (!isPlainObject(patch)) return null;
    for (const [key, value] of Object.entries(patch)) {
        const path = prefix ? `${prefix}.${key}` : key;
        const existing = isPlainObject(base) ? base[key] : undefined;
        if (!isPlainObject(base) || !(key in base)) return path;
        if (isPlainObject(value) && isPlainObject(existing)) {
            const unknown = findUnknownPatchKey(existing, value, path);
            if (unknown) return unknown;
        }
    }
    return null;
};

export const diffSettingsKeys = (
    previous: unknown,
    next: unknown,
    prefix = "",
): string[] => {
    if (isPlainObject(previous) && isPlainObject(next)) {
        const changed: string[] = [];
        const keys = new Set([
            ...Object.keys(previous),
            ...Object.keys(next),
        ]);
        for (const key of keys) {
            const path = prefix ? `${prefix}.${key}` : key;
            if (!(key in previous) || !(key in next)) {
                changed.push(path);
                continue;
            }
            changed.push(
                ...diffSettingsKeys(previous[key], next[key], path),
            );
        }
        return changed;
    }
    if (JSON.stringify(previous) === JSON.stringify(next)) return [];
    return prefix ? [prefix] : [];
};

export const collectResetKeys = (request: SettingsResetRequest) => {
    const keys = [
        ...(request.key ? [request.key] : []),
        ...(request.keys ?? []),
    ];
    return [...new Set(keys)];
};
