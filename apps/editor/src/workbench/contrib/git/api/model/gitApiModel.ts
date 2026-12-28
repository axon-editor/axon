/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    isAbsoluteTabPath,
    isVirtualTabUri,
} from "@axon-editor/shared/tabs/paths";

export interface GitWorkspaceRoot {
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

export type GitPathResolution = ResolvedPath | PathFailure;

export const normalizeGitPath = (value: string) =>
    value.replaceAll("\\", "/").replace(/\/+$/, "");

const hasParentTraversal = (value: string) =>
    value
        .replaceAll("\\", "/")
        .split("/")
        .some((segment) => segment === "..");

const isPathInside = (candidatePath: string, rootPath: string) => {
    const candidate = normalizeGitPath(candidatePath);
    const root = normalizeGitPath(rootPath);
    return candidate === root || candidate.startsWith(`${root}/`);
};

const getRootPaths = (
    activeRootPath: string | null,
    workspaceRoots: GitWorkspaceRoot[],
) => {
    if (workspaceRoots.length > 0) {
        return workspaceRoots.map((root) => root.path);
    }
    // The layout can briefly render before workspaceRoots catches up with the
    // restored folderPath. Falling back to the active path keeps Git usable in
    // that startup window without widening beyond the open workspace.
    return activeRootPath ? [activeRootPath] : [];
};

export const resolveGitRoot = (
    rawRootPath: string | undefined,
    activeRootPath: string | null,
    workspaceRoots: GitWorkspaceRoot[],
): GitPathResolution => {
    if (rawRootPath !== undefined && isVirtualTabUri(rawRootPath)) {
        return { ok: false, message: "Git root must be a filesystem path." };
    }
    if (rawRootPath !== undefined && hasParentTraversal(rawRootPath)) {
        return {
            ok: false,
            message: "Git paths cannot contain parent directory segments.",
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
    const normalized = normalizeGitPath(resolvedPath);
    const matchedRoot = getRootPaths(activeRootPath, workspaceRoots).find(
        (rootPath) => normalizeGitPath(rootPath) === normalized,
    );
    if (!matchedRoot) {
        return {
            ok: false,
            message: "The requested root is not an open workspace root.",
        };
    }
    return { ok: true, path: matchedRoot };
};

export const resolveGitFilePath = (
    rawFilePath: string,
    activeRootPath: string | null,
    workspaceRoots: GitWorkspaceRoot[],
): GitPathResolution => {
    if (isVirtualTabUri(rawFilePath)) {
        return { ok: false, message: "Git paths must be filesystem paths." };
    }
    if (hasParentTraversal(rawFilePath)) {
        return {
            ok: false,
            message: "Git paths cannot contain parent directory segments.",
        };
    }
    if (!isAbsoluteTabPath(rawFilePath) && !activeRootPath) {
        return { ok: false, message: "Open a workspace first." };
    }
    const resolvedPath = isAbsoluteTabPath(rawFilePath)
        ? rawFilePath
        : `${activeRootPath!.replace(/[\\/]$/, "")}/${rawFilePath}`;
    const rootPaths = getRootPaths(activeRootPath, workspaceRoots);
    if (!rootPaths.some((rootPath) => isPathInside(resolvedPath, rootPath))) {
        return {
            ok: false,
            message: "Path is outside the approved workspaces.",
        };
    }
    return { ok: true, path: resolvedPath };
};
