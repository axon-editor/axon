/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    isAbsoluteTabPath,
    isVirtualTabUri,
} from "@axon-editor/shared/tabs/paths";

export interface DebugWorkspaceRoot {
    path: string;
}

interface ResolvedPath {
    ok: true;
    path: string;
}

interface PathFailure {
    ok: false;
    message: string;
}

export type DebugRootResolution = ResolvedPath | PathFailure;
export type DebugPathResolution = ResolvedPath | PathFailure;

const normalizePath = (value: string) => {
    const normalized = value.replaceAll("\\", "/").replace(/\/+$/, "");
    return normalized === "" && value.startsWith("/") ? "/" : normalized;
};

const hasParentTraversal = (value: string) =>
    value
        .replaceAll("\\", "/")
        .split("/")
        .some((segment) => segment === "..");

const getRootPaths = (
    activeRootPath: string | null,
    workspaceRoots: DebugWorkspaceRoot[],
) => {
    if (workspaceRoots.length > 0) {
        return workspaceRoots.map((root) => root.path);
    }
    return activeRootPath ? [activeRootPath] : [];
};

export const resolveDebugRoot = (
    rawRootPath: string | undefined,
    activeRootPath: string | null,
    workspaceRoots: DebugWorkspaceRoot[],
): DebugRootResolution => {
    if (rawRootPath !== undefined && isVirtualTabUri(rawRootPath)) {
        return { ok: false, message: "Debug root must be a filesystem path." };
    }
    if (rawRootPath !== undefined && hasParentTraversal(rawRootPath)) {
        return {
            ok: false,
            message: "Debug paths cannot contain parent directory segments.",
        };
    }
    if (rawRootPath === undefined) {
        return activeRootPath
            ? { ok: true, path: activeRootPath }
            : { ok: false, message: "Open a workspace first." };
    }
    if (!isAbsoluteTabPath(rawRootPath) && !activeRootPath) {
        return { ok: false, message: "Open a workspace first." };
    }
    const resolvedPath = isAbsoluteTabPath(rawRootPath)
        ? rawRootPath
        : `${activeRootPath!.replace(/[\\/]$/, "")}/${rawRootPath}`;
    const normalized = normalizePath(resolvedPath);
    const matchedRoot = getRootPaths(activeRootPath, workspaceRoots).find(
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

export const resolveDebugPath = (
    rawPath: string,
    rootPath: string,
    label: string,
): DebugPathResolution => {
    if (rawPath.trim() === "") {
        return { ok: false, message: `${label} is required.` };
    }
    if (isVirtualTabUri(rawPath)) {
        return {
            ok: false,
            message: `${label} must be a filesystem path.`,
        };
    }
    if (hasParentTraversal(rawPath)) {
        return {
            ok: false,
            message: `${label} cannot contain parent directory segments.`,
        };
    }
    const normalizedRoot = normalizePath(rootPath);
    const candidate = normalizePath(
        isAbsoluteTabPath(rawPath)
            ? rawPath
            : `${normalizedRoot.replace(/\/$/, "")}/${rawPath}`,
    );
    const insideRoot =
        candidate === normalizedRoot ||
        candidate.startsWith(
            normalizedRoot === "/" ? "/" : `${normalizedRoot}/`,
        );
    if (!insideRoot) {
        return {
            ok: false,
            message: `${label} must stay inside the selected workspace root.`,
        };
    }
    return { ok: true, path: candidate };
};
