/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { isExternalHandlerUrl } from "../url/externalUrl";
import {
    isDevServerUrl,
    workspacePathFromDevServerUrl,
} from "../workspace/devServerPath";

const FILE_URL_PATTERN = /^file:\/\//i;
const URL_SCHEME_PATTERN = /^[a-z][a-z\d+\-.]*:/i;
const WINDOWS_ABSOLUTE_PATH_PATTERN = /^[a-z]:[\\/]/i;
const WINDOWS_DRIVE_PATH_PATTERN = /^[a-z]:\//i;

export type WorkspaceLinkTarget =
    | { kind: "anchor"; id: string }
    | { kind: "external"; href: string }
    | { kind: "file"; path: string; suffix: string }
    | { kind: "invalid"; reason: "outside-workspace" | "unsupported" };

export interface ResolveWorkspaceLinkOptions {
    workspaceRoot: string | null;
    // Relative links resolve from this directory. Callers rendering a document
    // pass the document's directory; chat links default to the workspace root.
    baseDirectory?: string | null;
}

const safeDecode = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        // Malformed escapes should fall through to the raw path instead of
        // throwing inside a click handler and killing navigation.
        return value;
    }
};

const splitPathSuffix = (value: string) => {
    const markerIndex = value.search(/[?#]/);
    if (markerIndex === -1) return { pathname: value, suffix: "" };
    return {
        pathname: value.slice(0, markerIndex),
        suffix: value.slice(markerIndex),
    };
};

const normalizePathSegments = (pathValue: string) => {
    const segments: string[] = [];
    for (const segment of pathValue.replace(/\\/g, "/").split("/")) {
        if (!segment || segment === ".") continue;
        if (segment === "..") {
            // A traversal that would climb above the workspace root must fail
            // closed before any path is handed to an editor opener.
            if (!segments.length) return null;
            segments.pop();
            continue;
        }
        segments.push(segment);
    }
    return segments.join("/");
};

const normalizeWorkspaceRoot = (workspaceRoot: string) => {
    const normalized = workspaceRoot.replace(/\\/g, "/");
    return normalized === "/" ? "/" : normalized.replace(/\/+$/, "");
};

const isAbsolutePath = (pathValue: string) =>
    pathValue.startsWith("/") ||
    WINDOWS_ABSOLUTE_PATH_PATTERN.test(pathValue);

export const parentDirectoryOf = (filePath: string) => {
    const normalized = filePath.replace(/\\/g, "/");
    const separatorIndex = normalized.lastIndexOf("/");
    return separatorIndex > 0 ? normalized.slice(0, separatorIndex) : "/";
};

export const resolveWorkspaceFilePath = (
    pathValue: string,
    workspaceRoot: string,
): string | null => {
    const workspace = normalizeWorkspaceRoot(workspaceRoot);
    const normalizedPath = pathValue.replace(/\\/g, "/");
    let relative = normalizedPath;

    if (isAbsolutePath(normalizedPath)) {
        const workspacePrefix = workspace === "/" ? "/" : `${workspace}/`;
        if (
            normalizedPath !== workspace &&
            !normalizedPath.startsWith(workspacePrefix)
        ) {
            return null;
        }
        relative =
            workspace === "/"
                ? normalizedPath.replace(/^\/+/, "")
                : normalizedPath.slice(workspace.length).replace(/^\/+/, "");
    }

    const safeRelative = normalizePathSegments(relative);
    if (safeRelative === null) return null;
    if (!safeRelative) return workspace;
    return workspace === "/" ? `/${safeRelative}` : `${workspace}/${safeRelative}`;
};

const resolveFilePath = (
    pathValue: string,
    workspaceRoot: string | null,
    baseDirectory: string | null | undefined,
) => {
    if (!workspaceRoot) return null;

    const workspace = normalizeWorkspaceRoot(workspaceRoot);
    const normalizedPath = pathValue.replace(/\\/g, "/");
    if (isAbsolutePath(normalizedPath)) {
        if (WINDOWS_DRIVE_PATH_PATTERN.test(normalizedPath)) {
            return resolveWorkspaceFilePath(normalizedPath, workspace);
        }
        const workspacePrefix = workspace === "/" ? "/" : `${workspace}/`;
        if (
            normalizedPath === workspace ||
            normalizedPath.startsWith(workspacePrefix)
        ) {
            return resolveWorkspaceFilePath(normalizedPath, workspace);
        }
        // A leading slash is also how Markdown authors write workspace-root
        // links, so retry it as root-relative after the absolute lookup fails.
        return resolveWorkspaceFilePath(
            normalizedPath.replace(/^\/+/, ""),
            workspace,
        );
    }

    const base = (baseDirectory ?? workspaceRoot)
        .replace(/\\/g, "/")
        .replace(/\/+$/, "");
    return resolveWorkspaceFilePath(`${base}/${normalizedPath}`, workspace);
};

const fileUrlParts = (href: string) => {
    try {
        const url = new URL(href);
        const pathname = /^\/[a-z]:\//i.test(url.pathname)
            ? url.pathname.slice(1)
            : url.pathname;
        return {
            pathname: safeDecode(pathname),
            suffix: `${url.search}${url.hash}`,
        };
    } catch {
        return {
            pathname: safeDecode(href.replace(FILE_URL_PATTERN, "")),
            suffix: "",
        };
    }
};

const invalidTarget = (
    workspaceRoot: string | null,
): WorkspaceLinkTarget =>
    workspaceRoot
        ? { kind: "invalid", reason: "outside-workspace" }
        : { kind: "invalid", reason: "unsupported" };

export const resolveWorkspaceLink = (
    href: string,
    options: ResolveWorkspaceLinkOptions,
): WorkspaceLinkTarget => {
    const trimmed = href.trim();
    if (!trimmed) return { kind: "invalid", reason: "unsupported" };

    if (trimmed.startsWith("#")) {
        return { kind: "anchor", id: trimmed.slice(1) };
    }

    if (isDevServerUrl(trimmed)) {
        const devServerPath = workspacePathFromDevServerUrl(trimmed);
        if (!devServerPath || devServerPath === "/") {
            return invalidTarget(options.workspaceRoot);
        }
        const path = resolveFilePath(
            devServerPath,
            options.workspaceRoot,
            options.workspaceRoot,
        );
        return path
            ? { kind: "file", path, suffix: "" }
            : invalidTarget(options.workspaceRoot);
    }

    if (FILE_URL_PATTERN.test(trimmed)) {
        const { pathname, suffix } = fileUrlParts(trimmed);
        if (!options.workspaceRoot) return invalidTarget(null);
        const path = resolveWorkspaceFilePath(pathname, options.workspaceRoot);
        return path
            ? { kind: "file", path, suffix }
            : invalidTarget(options.workspaceRoot);
    }

    if (isExternalHandlerUrl(trimmed)) {
        return { kind: "external", href: trimmed };
    }

    if (WINDOWS_ABSOLUTE_PATH_PATTERN.test(trimmed)) {
        const path = resolveFilePath(
            safeDecode(trimmed),
            options.workspaceRoot,
            options.baseDirectory,
        );
        return path
            ? { kind: "file", path, suffix: "" }
            : invalidTarget(options.workspaceRoot);
    }

    if (URL_SCHEME_PATTERN.test(trimmed)) {
        return { kind: "invalid", reason: "unsupported" };
    }

    const { pathname, suffix } = splitPathSuffix(trimmed);
    if (!pathname) return { kind: "invalid", reason: "unsupported" };
    const path = resolveFilePath(
        safeDecode(pathname),
        options.workspaceRoot,
        options.baseDirectory,
    );
    return path
        ? { kind: "file", path, suffix }
        : invalidTarget(options.workspaceRoot);
};
