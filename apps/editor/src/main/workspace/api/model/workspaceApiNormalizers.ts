/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    WorkspaceEntry,
    WorkspaceFileChangeKind,
    WorkspaceFileContent,
    WorkspaceFilesChangedEvent,
    WorkspaceIndexSummary,
    WorkspaceIndexedFile,
    WorkspaceReadDirectoryRequest,
    WorkspaceReadFileRequest,
    WorkspaceRootInfo,
    WorkspaceSearchMatch,
    WorkspaceSearchRequest,
    WorkspaceWriteFileRequest,
} from "@axon/workspace-api";
import type { WorkspaceApiHostResult } from "../../../../shared/workspace/extensionApi/workspaceApi";

type Validation<T> =
    | { ok: true; request: T }
    | { ok: false; message: string };

const CHANGE_KINDS = new Set<WorkspaceFileChangeKind>([
    "create",
    "change",
    "delete",
    "unknown",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value);

const readOptionalPath = (
    raw: unknown,
    label: string,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, value: undefined };
    if (typeof raw !== "string") {
        return { ok: false, message: `${label} must be a string.` };
    }
    const trimmed = raw.trim();
    if (trimmed === "") {
        return { ok: false, message: `${label} cannot be empty.` };
    }
    return { ok: true, value: trimmed };
};

const readRequiredPath = (
    raw: unknown,
    label: string,
): { ok: true; value: string } | { ok: false; message: string } => {
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: `${label} is required.` };
    }
    return { ok: true, value: raw.trim() };
};

export const normalizeReadDirectoryRequest = (
    raw: unknown,
): Validation<WorkspaceReadDirectoryRequest> => {
    if (raw === undefined || raw === null) {
        return { ok: true, request: {} };
    }
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "A directory request must be an object.",
        };
    }
    const path = readOptionalPath(raw.path, "Directory path");
    if (!path.ok) return path;
    return {
        ok: true,
        request: path.value === undefined ? {} : { path: path.value },
    };
};

export const normalizeReadFileRequest = (
    raw: unknown,
): Validation<WorkspaceReadFileRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A file request must be an object." };
    }
    const path = readRequiredPath(raw.path, "File path");
    if (!path.ok) return path;
    return { ok: true, request: { path: path.value } };
};

export const normalizeWriteFileRequest = (
    raw: unknown,
): Validation<WorkspaceWriteFileRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A write request must be an object." };
    }
    const path = readRequiredPath(raw.path, "File path");
    if (!path.ok) return path;
    if (typeof raw.content !== "string") {
        return {
            ok: false,
            message: "File content must be a string.",
        };
    }
    return {
        ok: true,
        request: { path: path.value, content: raw.content },
    };
};

export const normalizeSearchRequest = (
    raw: unknown,
): Validation<WorkspaceSearchRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A search request must be an object." };
    }
    if (typeof raw.query !== "string" || raw.query.trim() === "") {
        return { ok: false, message: "A search query is required." };
    }
    const rootPath = readOptionalPath(raw.rootPath, "Search root path");
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request: {
            query: raw.query.trim(),
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

export const normalizeIndexRequest = (
    raw: unknown,
): Validation<{ rootPath?: string }> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "An index request must be an object." };
    }
    const rootPath = readOptionalPath(raw.rootPath, "Index root path");
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request:
            rootPath.value === undefined ? {} : { rootPath: rootPath.value },
    };
};

const normalizeRootInfo = (raw: unknown): WorkspaceRootInfo | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        typeof raw.name !== "string" ||
        typeof raw.path !== "string" ||
        typeof raw.active !== "boolean" ||
        (raw.trusted !== null && typeof raw.trusted !== "boolean")
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        name: raw.name,
        path: raw.path,
        trusted: raw.trusted,
        active: raw.active,
    };
};

const normalizeEntry = (raw: unknown): WorkspaceEntry | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.name !== "string" ||
        typeof raw.path !== "string" ||
        typeof raw.relativePath !== "string" ||
        (raw.kind !== "file" && raw.kind !== "directory")
    ) {
        return undefined;
    }
    return {
        name: raw.name,
        path: raw.path,
        relativePath: raw.relativePath,
        kind: raw.kind,
    };
};

const normalizeFileContent = (raw: unknown): WorkspaceFileContent | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.path !== "string" ||
        typeof raw.relativePath !== "string" ||
        typeof raw.content !== "string" ||
        typeof raw.readOnly !== "boolean" ||
        typeof raw.external !== "boolean"
    ) {
        return undefined;
    }
    return {
        path: raw.path,
        relativePath: raw.relativePath,
        content: raw.content,
        readOnly: raw.readOnly,
        external: raw.external,
    };
};

const normalizeSearchMatch = (raw: unknown): WorkspaceSearchMatch | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.path !== "string" ||
        typeof raw.relativePath !== "string" ||
        !Number.isInteger(raw.line) ||
        !Number.isInteger(raw.column) ||
        typeof raw.preview !== "string"
    ) {
        return undefined;
    }
    const line = raw.line as number;
    const column = raw.column as number;
    if (line < 1 || column < 1) return undefined;
    return {
        path: raw.path,
        relativePath: raw.relativePath,
        line,
        column,
        preview: raw.preview,
    };
};

const normalizeIndexedFile = (raw: unknown): WorkspaceIndexedFile | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.name !== "string" ||
        typeof raw.path !== "string" ||
        typeof raw.relativePath !== "string" ||
        typeof raw.extension !== "string" ||
        (raw.languageId !== null && typeof raw.languageId !== "string") ||
        !isFiniteNumber(raw.sizeBytes) ||
        typeof raw.modifiedAt !== "string"
    ) {
        return undefined;
    }
    return {
        name: raw.name,
        path: raw.path,
        relativePath: raw.relativePath,
        extension: raw.extension,
        languageId: raw.languageId,
        sizeBytes: raw.sizeBytes,
        modifiedAt: raw.modifiedAt,
    };
};

const normalizeIndexSummary = (raw: unknown): WorkspaceIndexSummary | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.workspacePath !== "string" ||
        typeof raw.generatedAt !== "string" ||
        !isFiniteNumber(raw.indexedFileCount) ||
        !isFiniteNumber(raw.folderCount) ||
        typeof raw.truncated !== "boolean" ||
        !isRecord(raw.languageCounts) ||
        !Array.isArray(raw.files)
    ) {
        return undefined;
    }
    const languageCounts: Record<string, number> = {};
    for (const [languageId, count] of Object.entries(raw.languageCounts)) {
        if (isFiniteNumber(count)) languageCounts[languageId] = count;
    }
    const files = raw.files
        .map(normalizeIndexedFile)
        .filter((file): file is WorkspaceIndexedFile => file !== undefined);
    return {
        workspacePath: raw.workspacePath,
        generatedAt: raw.generatedAt,
        indexedFileCount: raw.indexedFileCount,
        folderCount: raw.folderCount,
        truncated: raw.truncated,
        languageCounts,
        files,
    };
};

export const normalizeWorkspaceHostResult = (
    raw: unknown,
): WorkspaceApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The workspace host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Workspace operation failed.";
    const result: WorkspaceApiHostResult = { ok: raw.ok, message };
    if (Array.isArray(raw.roots)) {
        result.roots = raw.roots
            .map(normalizeRootInfo)
            .filter((root): root is WorkspaceRootInfo => root !== undefined);
    }
    if (raw.root === null) {
        result.root = null;
    } else {
        const root = normalizeRootInfo(raw.root);
        if (root) result.root = root;
    }
    if (typeof raw.path === "string") result.path = raw.path;
    if (Array.isArray(raw.entries)) {
        result.entries = raw.entries
            .map(normalizeEntry)
            .filter((entry): entry is WorkspaceEntry => entry !== undefined);
    }
    const file = normalizeFileContent(raw.file);
    if (file) result.file = file;
    if (Array.isArray(raw.matches)) {
        result.matches = raw.matches
            .map(normalizeSearchMatch)
            .filter((match): match is WorkspaceSearchMatch => match !== undefined);
    }
    const index = normalizeIndexSummary(raw.index);
    if (index) result.index = index;
    return result;
};

export const normalizeWorkspaceFilesChangedEvent = (
    raw: unknown,
): WorkspaceFilesChangedEvent | null => {
    if (
        !isRecord(raw) ||
        typeof raw.rootPath !== "string" ||
        raw.rootPath.trim() === "" ||
        !Array.isArray(raw.changes)
    ) {
        return null;
    }
    const changes = raw.changes.flatMap((item) => {
        if (
            !isRecord(item) ||
            typeof item.path !== "string" ||
            item.path.trim() === ""
        ) {
            return [];
        }
        const relativePath =
            typeof item.relativePath === "string" && item.relativePath !== ""
                ? item.relativePath
                : item.path;
        const kind = CHANGE_KINDS.has(item.kind as WorkspaceFileChangeKind)
            ? (item.kind as WorkspaceFileChangeKind)
            : "unknown";
        return [{ path: item.path, relativePath, kind }];
    });
    // File watchers can fire without a usable path when the OS reports an
    // unknown rename. Dropping those empty envelopes avoids waking extension
    // listeners for an event they cannot act on.
    if (changes.length === 0) return null;
    return { rootPath: raw.rootPath, changes };
};
