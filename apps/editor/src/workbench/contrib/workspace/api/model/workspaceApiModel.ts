/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    WorkspaceFilesChangedEvent,
    WorkspaceRootInfo,
} from "@axon/workspace-api";
import {
    isAbsoluteTabPath,
    isVirtualTabUri,
} from "@axon-editor/shared/tabs/paths";
import type { FolderChangeEvent } from "@axon-editor/shared/workspace/fs";

export interface WorkspaceRootInput {
    id: string;
    name: string;
    path: string;
    trusted: boolean | null;
}

interface ResolvedPath {
    ok: true;
    path: string;
}

interface PathFailure {
    ok: false;
    message: string;
}

export type WorkspacePathResolution = ResolvedPath | PathFailure;

export const normalizeWorkspacePath = (value: string) =>
    value.replaceAll("\\", "/").replace(/\/+$/, "");

export const isPathInsideWorkspaceRoot = (
    candidatePath: string,
    rootPath: string,
) => {
    const candidate = normalizeWorkspacePath(candidatePath);
    const root = normalizeWorkspacePath(rootPath);
    return candidate === root || candidate.startsWith(`${root}/`);
};

export const workspaceRelativePath = (
    candidatePath: string,
    rootPath: string,
) => {
    const candidate = normalizeWorkspacePath(candidatePath);
    const root = normalizeWorkspacePath(rootPath);
    if (candidate === root) return "";
    if (candidate.startsWith(`${root}/`)) {
        return candidate.slice(root.length + 1);
    }
    return candidate;
};

const getWorkspaceRootName = (folderPath: string) =>
    folderPath.split(/[\\/]/).filter(Boolean).pop() ?? "workspace";

export const buildWorkspaceRootInputs = (
    roots: WorkspaceRootInput[],
    folderPath: string | null,
    workspaceTrusted: boolean,
): WorkspaceRootInput[] => {
    if (roots.length > 0) return roots;
    if (!folderPath) return [];
    // Session restore can expose folderPath one render before workspaceRoots is
    // populated. Synthesizing the same root keeps root queries and path checks
    // consistent during that brief startup window.
    return [
        {
            id: folderPath,
            name: getWorkspaceRootName(folderPath),
            path: folderPath,
            trusted: workspaceTrusted,
        },
    ];
};

export const buildWorkspaceRootInfos = (
    roots: WorkspaceRootInput[],
    activeRootId: string | null,
    folderPath: string | null,
): WorkspaceRootInfo[] =>
    roots.map((root) => ({
        id: root.id,
        name: root.name,
        path: root.path,
        trusted: root.trusted,
        active:
            activeRootId !== null
                ? root.id === activeRootId
                : folderPath !== null && root.path === folderPath,
    }));

export const getActiveWorkspaceRootInfo = (
    infos: WorkspaceRootInfo[],
    activeRootId: string | null,
    folderPath: string | null,
) =>
    (activeRootId !== null
        ? infos.find((root) => root.id === activeRootId)
        : undefined) ??
    infos.find((root) => folderPath !== null && root.path === folderPath) ??
    infos.find((root) => root.active) ??
    null;

export const findWorkspaceRootForPath = (
    candidatePath: string,
    roots: WorkspaceRootInput[],
) =>
    roots
        .filter((root) =>
            isPathInsideWorkspaceRoot(candidatePath, root.path),
        )
        .sort(
            (left, right) =>
                normalizeWorkspacePath(right.path).length -
                normalizeWorkspacePath(left.path).length,
        )[0] ?? null;

export const resolveWorkspacePath = (
    rawPath: string | undefined,
    activeRoot: WorkspaceRootInfo | null,
): WorkspacePathResolution => {
    if (rawPath !== undefined && isVirtualTabUri(rawPath)) {
        return {
            ok: false,
            message: "Workspace paths must be filesystem paths.",
        };
    }
    if (
        rawPath !== undefined &&
        rawPath
            .replaceAll("\\", "/")
            .split("/")
            .some((segment) => segment === "..")
    ) {
        // The main capability registry would reject traversal anyway, but
        // rejecting it before routing avoids sending paths that look contained
        // to the renderer's prefix check yet escape the approved root on disk.
        return {
            ok: false,
            message: "Workspace paths cannot contain parent directory segments.",
        };
    }
    if (!rawPath) {
        if (!activeRoot) {
            return { ok: false, message: "Open a workspace first." };
        }
        return { ok: true, path: activeRoot.path };
    }
    if (isAbsoluteTabPath(rawPath)) {
        return { ok: true, path: rawPath };
    }
    if (!activeRoot) {
        return { ok: false, message: "Open a workspace first." };
    }
    return {
        ok: true,
        path: `${activeRoot.path.replace(/[\\/]$/, "")}/${rawPath}`,
    };
};

export const resolveWorkspaceRootRequest = (
    rawRootPath: string | undefined,
    activeRoot: WorkspaceRootInfo | null,
    roots: WorkspaceRootInput[],
): { ok: true; root: WorkspaceRootInfo } | PathFailure => {
    if (rawRootPath === undefined) {
        return activeRoot
            ? { ok: true, root: activeRoot }
            : { ok: false, message: "Open a workspace first." };
    }
    const resolvedPath = resolveWorkspacePath(rawRootPath, activeRoot);
    if (!resolvedPath.ok) return resolvedPath;
    const normalized = normalizeWorkspacePath(resolvedPath.path);
    const match = roots.find(
        (root) => normalizeWorkspacePath(root.path) === normalized,
    );
    if (!match) {
        return {
            ok: false,
            message: "The requested root is not an open workspace root.",
        };
    }
    return {
        ok: true,
        root: {
            id: match.id,
            name: match.name,
            path: match.path,
            trusted: match.trusted,
            active: activeRoot?.id === match.id,
        },
    };
};

export const normalizeFolderChangeEvent = (
    event: FolderChangeEvent | undefined,
    rootPath: string,
): WorkspaceFilesChangedEvent | null => {
    if (!event) return null;
    const rawChanges =
        event.changes && event.changes.length > 0
            ? event.changes
            : event.path
              ? [{ path: event.path, kind: event.kind ?? "unknown" }]
              : [];
    const changes = rawChanges.flatMap((change) => {
        if (!change.path) return [];
        return [
            {
                path: change.path,
                relativePath: workspaceRelativePath(change.path, rootPath),
                kind: change.kind ?? "unknown",
            },
        ];
    });
    if (changes.length === 0) return null;
    return { rootPath, changes };
};
