/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    GitBranchAction,
    GitConflictResolution,
    GitDiffRequest,
    GitFileAction,
    GitFileRequest,
    GitHistoryRequest,
    GitOpenDiffRequest,
    GitRootRequest,
    GitStashAction,
    GitWorktreeAction,
} from "@axon/git-api";

type Validation<T> =
    | { ok: true; request: T }
    | { ok: false; message: string };

const FILE_ACTIONS = new Set<GitFileAction>(["stage", "unstage", "discard"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const readRequiredString = (
    raw: unknown,
    label: string,
): { ok: true; value: string } | { ok: false; message: string } => {
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: `${label} is required.` };
    }
    return { ok: true, value: raw.trim() };
};

const readOptionalString = (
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

const readOptionalBoolean = (
    raw: unknown,
    label: string,
): { ok: true; value: boolean | undefined } | { ok: false; message: string } => {
    if (raw === undefined) return { ok: true, value: undefined };
    if (typeof raw !== "boolean") {
        return { ok: false, message: `${label} must be a boolean.` };
    }
    return { ok: true, value: raw };
};

export const normalizeRootRequest = (
    raw: unknown,
): Validation<GitRootRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    return {
        ok: true,
        request:
            rootPath.value === undefined ? {} : { rootPath: rootPath.value },
    };
};

export const normalizeFileRequest = (
    raw: unknown,
): Validation<GitFileRequest> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git file request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const filePath = readRequiredString(raw.filePath, "Git file path");
    if (!filePath.ok) return filePath;
    return {
        ok: true,
        request: {
            filePath: filePath.value,
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

export const normalizeDiffRequest = (
    raw: unknown,
): Validation<GitDiffRequest> => {
    const base = normalizeFileRequest(raw);
    if (!base.ok) return base;
    const input = raw as Record<string, unknown>;
    const staged = readOptionalBoolean(input.staged, "Git staged flag");
    if (!staged.ok) return staged;
    const untracked = readOptionalBoolean(
        input.untracked,
        "Git untracked flag",
    );
    if (!untracked.ok) return untracked;
    return {
        ok: true,
        request: {
            ...base.request,
            ...(staged.value === undefined ? {} : { staged: staged.value }),
            ...(untracked.value === undefined
                ? {}
                : { untracked: untracked.value }),
        },
    };
};

export const normalizeHistoryRequest = (
    raw: unknown,
): Validation<GitHistoryRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git history request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const filePath = readOptionalString(raw.filePath, "Git file path");
    if (!filePath.ok) return filePath;
    return {
        ok: true,
        request: {
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
            ...(filePath.value === undefined
                ? {}
                : { filePath: filePath.value }),
        },
    };
};

export const normalizeCommitDetailRequest = (
    raw: unknown,
): Validation<{ rootPath?: string; hash: string }> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git commit request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const hash = readRequiredString(raw.hash, "Git commit hash");
    if (!hash.ok) return hash;
    return {
        ok: true,
        request: {
            hash: hash.value,
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

export const normalizeCommitDiffRequest = (
    raw: unknown,
): Validation<{
    rootPath?: string;
    hash: string;
    filePath?: string;
    oldPath?: string;
}> => {
    const base = normalizeCommitDetailRequest(raw);
    if (!base.ok) return base;
    const input = raw as Record<string, unknown>;
    const filePath = readOptionalString(input.filePath, "Git file path");
    if (!filePath.ok) return filePath;
    const oldPath = readOptionalString(input.oldPath, "Git old path");
    if (!oldPath.ok) return oldPath;
    return {
        ok: true,
        request: {
            ...base.request,
            ...(filePath.value === undefined
                ? {}
                : { filePath: filePath.value }),
            ...(oldPath.value === undefined ? {} : { oldPath: oldPath.value }),
        },
    };
};

export const normalizeFileActionRequest = (
    raw: unknown,
): Validation<{ rootPath?: string; filePath: string; action: GitFileAction }> => {
    const base = normalizeFileRequest(raw);
    if (!base.ok) return base;
    const input = raw as Record<string, unknown>;
    if (
        typeof input.action !== "string" ||
        !FILE_ACTIONS.has(input.action as GitFileAction)
    ) {
        return {
            ok: false,
            message: "Git file action must be stage, unstage, or discard.",
        };
    }
    return {
        ok: true,
        request: {
            ...base.request,
            action: input.action as GitFileAction,
        },
    };
};

export const normalizeCommitRequest = (
    raw: unknown,
): Validation<{ rootPath?: string; message: string }> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git commit request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const message = readRequiredString(raw.message, "Git commit message");
    if (!message.ok) return message;
    return {
        ok: true,
        request: {
            message: message.value,
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

const normalizeBranchAction = (
    raw: unknown,
): Validation<GitBranchAction> => {
    if (!isRecord(raw) || typeof raw.type !== "string") {
        return { ok: false, message: "A Git branch action is required." };
    }
    if (raw.type === "checkout") {
        const name = readRequiredString(raw.name, "Branch name");
        if (!name.ok) return name;
        return { ok: true, request: { type: "checkout", name: name.value } };
    }
    if (raw.type === "create") {
        const name = readRequiredString(raw.name, "Branch name");
        if (!name.ok) return name;
        const checkout = readOptionalBoolean(
            raw.checkout,
            "Branch checkout flag",
        );
        if (!checkout.ok) return checkout;
        return {
            ok: true,
            request: {
                type: "create",
                name: name.value,
                ...(checkout.value === undefined
                    ? {}
                    : { checkout: checkout.value }),
            },
        };
    }
    if (raw.type === "delete") {
        const name = readRequiredString(raw.name, "Branch name");
        if (!name.ok) return name;
        const force = readOptionalBoolean(raw.force, "Branch force flag");
        if (!force.ok) return force;
        return {
            ok: true,
            request: {
                type: "delete",
                name: name.value,
                ...(force.value === undefined ? {} : { force: force.value }),
            },
        };
    }
    if (raw.type === "rename") {
        const oldName = readRequiredString(raw.oldName, "Old branch name");
        if (!oldName.ok) return oldName;
        const newName = readRequiredString(raw.newName, "New branch name");
        if (!newName.ok) return newName;
        return {
            ok: true,
            request: {
                type: "rename",
                oldName: oldName.value,
                newName: newName.value,
            },
        };
    }
    return { ok: false, message: "Unsupported Git branch action." };
};

export const normalizeBranchActionRequest = (
    raw: unknown,
): Validation<{ rootPath?: string; action: GitBranchAction }> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git branch request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const action = normalizeBranchAction(raw.action);
    if (!action.ok) return action;
    return {
        ok: true,
        request: {
            action: action.request,
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

const normalizeStashAction = (raw: unknown): Validation<GitStashAction> => {
    if (!isRecord(raw) || typeof raw.type !== "string") {
        return { ok: false, message: "A Git stash action is required." };
    }
    if (raw.type === "create") {
        const message =
            raw.message === undefined
                ? { ok: true as const, value: undefined }
                : typeof raw.message === "string"
                  ? { ok: true as const, value: raw.message }
                  : {
                        ok: false as const,
                        message: "Stash message must be a string.",
                    };
        if (!message.ok) return message;
        const includeUntracked = readOptionalBoolean(
            raw.includeUntracked,
            "Stash include-untracked flag",
        );
        if (!includeUntracked.ok) return includeUntracked;
        return {
            ok: true,
            request: {
                type: "create",
                ...(message.value === undefined
                    ? {}
                    : { message: message.value }),
                ...(includeUntracked.value === undefined
                    ? {}
                    : { includeUntracked: includeUntracked.value }),
            },
        };
    }
    if (
        raw.type === "apply" ||
        raw.type === "pop" ||
        raw.type === "drop"
    ) {
        const selector = readRequiredString(raw.selector, "Stash selector");
        if (!selector.ok) return selector;
        return {
            ok: true,
            request: { type: raw.type, selector: selector.value },
        };
    }
    return { ok: false, message: "Unsupported Git stash action." };
};

export const normalizeStashActionRequest = (
    raw: unknown,
): Validation<{ rootPath?: string; action: GitStashAction }> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git stash request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const action = normalizeStashAction(raw.action);
    if (!action.ok) return action;
    return {
        ok: true,
        request: {
            action: action.request,
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

const normalizeConflictResolution = (
    raw: unknown,
): Validation<GitConflictResolution> => {
    if (!isRecord(raw) || typeof raw.type !== "string") {
        return { ok: false, message: "A Git conflict resolution is required." };
    }
    if (
        raw.type !== "ours" &&
        raw.type !== "theirs" &&
        raw.type !== "markResolved"
    ) {
        return { ok: false, message: "Unsupported Git conflict resolution." };
    }
    const path = readRequiredString(raw.path, "Conflict file path");
    if (!path.ok) return path;
    return {
        ok: true,
        request: { type: raw.type, path: path.value },
    };
};

export const normalizeConflictResolutionRequest = (
    raw: unknown,
): Validation<{ rootPath?: string; resolution: GitConflictResolution }> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git conflict request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const resolution = normalizeConflictResolution(raw.resolution);
    if (!resolution.ok) return resolution;
    return {
        ok: true,
        request: {
            resolution: resolution.request,
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

const normalizeWorktreeAction = (
    raw: unknown,
): Validation<GitWorktreeAction> => {
    if (!isRecord(raw) || typeof raw.type !== "string") {
        return { ok: false, message: "A Git worktree action is required." };
    }
    if (raw.type === "add") {
        const path = readRequiredString(raw.path, "Worktree path");
        if (!path.ok) return path;
        const branch = readOptionalString(raw.branch, "Worktree branch");
        if (!branch.ok) return branch;
        const createBranch = readOptionalString(
            raw.createBranch,
            "Worktree create-branch name",
        );
        if (!createBranch.ok) return createBranch;
        return {
            ok: true,
            request: {
                type: "add",
                path: path.value,
                ...(branch.value === undefined ? {} : { branch: branch.value }),
                ...(createBranch.value === undefined
                    ? {}
                    : { createBranch: createBranch.value }),
            },
        };
    }
    if (raw.type === "remove") {
        const path = readRequiredString(raw.path, "Worktree path");
        if (!path.ok) return path;
        const force = readOptionalBoolean(raw.force, "Worktree force flag");
        if (!force.ok) return force;
        return {
            ok: true,
            request: {
                type: "remove",
                path: path.value,
                ...(force.value === undefined ? {} : { force: force.value }),
            },
        };
    }
    if (raw.type === "prune") {
        return { ok: true, request: { type: "prune" } };
    }
    return { ok: false, message: "Unsupported Git worktree action." };
};

export const normalizeWorktreeActionRequest = (
    raw: unknown,
): Validation<{ rootPath?: string; action: GitWorktreeAction }> => {
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git worktree request must be an object." };
    }
    const rootPath = readOptionalString(raw.rootPath, "Git root path");
    if (!rootPath.ok) return rootPath;
    const action = normalizeWorktreeAction(raw.action);
    if (!action.ok) return action;
    return {
        ok: true,
        request: {
            action: action.request,
            ...(rootPath.value === undefined ? {} : { rootPath: rootPath.value }),
        },
    };
};

export const normalizeOpenDiffRequest = (
    raw: unknown,
): Validation<GitOpenDiffRequest> => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return { ok: false, message: "A Git diff request must be an object." };
    }
    const filePath = readOptionalString(raw.filePath, "Git file path");
    if (!filePath.ok) return filePath;
    return {
        ok: true,
        request:
            filePath.value === undefined ? {} : { filePath: filePath.value },
    };
};
