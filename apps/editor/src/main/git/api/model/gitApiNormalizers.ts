/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    GitActionResult,
    GitBlameLine,
    GitBlameResult,
    GitBranch,
    GitBranchListResult,
    GitChange,
    GitCommitDiffResult,
    GitCommitResult,
    GitConflictFile,
    GitConflictListResult,
    GitDiffResult,
    GitFileState,
    GitGraphCommit,
    GitGraphResult,
    GitHistoryCommit,
    GitHistoryFile,
    GitHistoryResult,
    GitStatusResult,
    GitStashEntry,
    GitStashListResult,
    GitWorktree,
    GitWorktreeListResult,
} from "@axon/git-api";
import type { GitApiHostResult } from "../../../../shared/git/extensionApi/gitApi";

const FILE_STATES = new Set<GitFileState>([
    "modified",
    "added",
    "deleted",
    "renamed",
    "copied",
    "untracked",
    "ignored",
    "unknown",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value);

const isNullableString = (value: unknown): value is string | null =>
    value === null || typeof value === "string";

export const emptyGitStatusResult = (): GitStatusResult => ({
    isRepository: false,
    root: null,
    branch: null,
    changes: [],
    ignoredPaths: [],
});

export const emptyGitDiffResult = (path = ""): GitDiffResult => ({
    path,
    diff: "",
    binary: false,
});

export const emptyGitBlameResult = (): GitBlameResult => ({
    path: null,
    lines: [],
    messages: {},
});

export const emptyGitHistoryResult = (): GitHistoryResult => ({
    isRepository: false,
    root: null,
    branch: null,
    commits: [],
});

export const emptyGitCommitDiffResult = (
    hash: string,
): GitCommitDiffResult => ({
    hash,
    path: null,
    diff: "",
    binary: false,
});

export const emptyGitGraphResult = (message: string): GitGraphResult => ({
    ok: false,
    message,
    root: null,
    branch: null,
    commits: [],
});

export const emptyGitActionResult = (message: string): GitActionResult => ({
    ok: false,
    message,
});

export const emptyGitCommitResult = (message: string): GitCommitResult => ({
    ok: false,
    message,
});

export const emptyGitBranchListResult = (
    message: string,
): GitBranchListResult => ({
    ok: false,
    message,
    current: null,
    branches: [],
});

export const emptyGitStashListResult = (
    message: string,
): GitStashListResult => ({
    ok: false,
    message,
    stashes: [],
});

export const emptyGitConflictListResult = (
    message: string,
): GitConflictListResult => ({
    ok: false,
    message,
    conflicts: [],
});

export const emptyGitWorktreeListResult = (
    message: string,
): GitWorktreeListResult => ({
    ok: false,
    message,
    worktrees: [],
});

const normalizeFileState = (raw: unknown): GitFileState | undefined =>
    typeof raw === "string" && FILE_STATES.has(raw as GitFileState)
        ? (raw as GitFileState)
        : undefined;

const normalizeChange = (raw: unknown): GitChange | undefined => {
    if (!isRecord(raw)) return undefined;
    const indexState = normalizeFileState(raw.indexState);
    const worktreeState = normalizeFileState(raw.worktreeState);
    if (
        typeof raw.path !== "string" ||
        typeof raw.absolutePath !== "string" ||
        !isNullableString(raw.oldPath) ||
        !indexState ||
        !worktreeState ||
        typeof raw.staged !== "boolean" ||
        typeof raw.unstaged !== "boolean"
    ) {
        return undefined;
    }
    return {
        path: raw.path,
        absolutePath: raw.absolutePath,
        oldPath: raw.oldPath,
        indexState,
        worktreeState,
        staged: raw.staged,
        unstaged: raw.unstaged,
    };
};

const normalizeStatusResult = (raw: unknown): GitStatusResult | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.isRepository !== "boolean" ||
        !isNullableString(raw.root) ||
        !isNullableString(raw.branch) ||
        !Array.isArray(raw.changes) ||
        !Array.isArray(raw.ignoredPaths)
    ) {
        return undefined;
    }
    return {
        isRepository: raw.isRepository,
        root: raw.root,
        branch: raw.branch,
        changes: raw.changes
            .map(normalizeChange)
            .filter((change): change is GitChange => change !== undefined),
        ignoredPaths: raw.ignoredPaths.filter(
            (path): path is string => typeof path === "string",
        ),
        ...(typeof raw.degraded === "boolean"
            ? { degraded: raw.degraded }
            : {}),
    };
};

const normalizeDiffResult = (raw: unknown): GitDiffResult | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.path !== "string" ||
        typeof raw.diff !== "string" ||
        typeof raw.binary !== "boolean"
    ) {
        return undefined;
    }
    return {
        path: raw.path,
        diff: raw.diff,
        binary: raw.binary,
        ...(typeof raw.baseContent === "string"
            ? { baseContent: raw.baseContent }
            : {}),
        ...(typeof raw.currentContent === "string"
            ? { currentContent: raw.currentContent }
            : {}),
    };
};

const normalizeBlameLine = (raw: unknown): GitBlameLine | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        !isFiniteNumber(raw.lineNumber) ||
        typeof raw.hash !== "string" ||
        typeof raw.shortHash !== "string" ||
        typeof raw.authorName !== "string" ||
        typeof raw.authorEmail !== "string" ||
        !isFiniteNumber(raw.authorTime) ||
        typeof raw.summary !== "string"
    ) {
        return undefined;
    }
    return {
        lineNumber: raw.lineNumber,
        hash: raw.hash,
        shortHash: raw.shortHash,
        authorName: raw.authorName,
        authorEmail: raw.authorEmail,
        ...(typeof raw.authorAvatarUrl === "string"
            ? { authorAvatarUrl: raw.authorAvatarUrl }
            : {}),
        ...(typeof raw.authorProfileUrl === "string"
            ? { authorProfileUrl: raw.authorProfileUrl }
            : {}),
        authorTime: raw.authorTime,
        summary: raw.summary,
    };
};

const normalizeBlameResult = (raw: unknown): GitBlameResult | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        !isNullableString(raw.path) ||
        !Array.isArray(raw.lines) ||
        !isRecord(raw.messages)
    ) {
        return undefined;
    }
    const messages: Record<string, string> = {};
    for (const [hash, message] of Object.entries(raw.messages)) {
        if (typeof message === "string") messages[hash] = message;
    }
    return {
        path: raw.path,
        lines: raw.lines
            .map(normalizeBlameLine)
            .filter((line): line is GitBlameLine => line !== undefined),
        messages,
    };
};

const normalizeHistoryFile = (raw: unknown): GitHistoryFile | undefined => {
    if (!isRecord(raw)) return undefined;
    const status = normalizeFileState(raw.status);
    if (
        typeof raw.path !== "string" ||
        typeof raw.absolutePath !== "string" ||
        !isNullableString(raw.oldPath) ||
        !status
    ) {
        return undefined;
    }
    return {
        path: raw.path,
        absolutePath: raw.absolutePath,
        oldPath: raw.oldPath,
        status,
    };
};

const normalizeHistoryCommit = (
    raw: unknown,
): GitHistoryCommit | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.hash !== "string" ||
        typeof raw.shortHash !== "string" ||
        typeof raw.subject !== "string" ||
        typeof raw.authorName !== "string" ||
        typeof raw.authorEmail !== "string" ||
        typeof raw.authorAvatarUrl !== "string" ||
        typeof raw.authorProfileUrl !== "string" ||
        typeof raw.date !== "string" ||
        typeof raw.relativeDate !== "string" ||
        typeof raw.body !== "string" ||
        !Array.isArray(raw.files)
    ) {
        return undefined;
    }
    return {
        hash: raw.hash,
        shortHash: raw.shortHash,
        subject: raw.subject,
        authorName: raw.authorName,
        authorEmail: raw.authorEmail,
        authorAvatarUrl: raw.authorAvatarUrl,
        authorProfileUrl: raw.authorProfileUrl,
        date: raw.date,
        relativeDate: raw.relativeDate,
        body: raw.body,
        files: raw.files
            .map(normalizeHistoryFile)
            .filter((file): file is GitHistoryFile => file !== undefined),
    };
};

const normalizeHistoryResult = (raw: unknown): GitHistoryResult | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.isRepository !== "boolean" ||
        !isNullableString(raw.root) ||
        !isNullableString(raw.branch) ||
        !Array.isArray(raw.commits)
    ) {
        return undefined;
    }
    return {
        isRepository: raw.isRepository,
        root: raw.root,
        branch: raw.branch,
        commits: raw.commits
            .map(normalizeHistoryCommit)
            .filter((commit): commit is GitHistoryCommit => commit !== undefined),
    };
};

const normalizeCommitDiffResult = (
    raw: unknown,
): GitCommitDiffResult | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.hash !== "string" ||
        !isNullableString(raw.path) ||
        typeof raw.diff !== "string" ||
        typeof raw.binary !== "boolean"
    ) {
        return undefined;
    }
    return {
        hash: raw.hash,
        path: raw.path,
        diff: raw.diff,
        binary: raw.binary,
        ...(typeof raw.baseContent === "string"
            ? { baseContent: raw.baseContent }
            : {}),
        ...(typeof raw.currentContent === "string"
            ? { currentContent: raw.currentContent }
            : {}),
    };
};

const normalizeGraphCommit = (raw: unknown): GitGraphCommit | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.hash !== "string" ||
        typeof raw.shortHash !== "string" ||
        !Array.isArray(raw.parents) ||
        !Array.isArray(raw.refs) ||
        typeof raw.subject !== "string" ||
        typeof raw.authorName !== "string" ||
        typeof raw.relativeDate !== "string" ||
        !isFiniteNumber(raw.lane)
    ) {
        return undefined;
    }
    return {
        hash: raw.hash,
        shortHash: raw.shortHash,
        parents: raw.parents.filter(
            (parent): parent is string => typeof parent === "string",
        ),
        refs: raw.refs.filter((ref): ref is string => typeof ref === "string"),
        subject: raw.subject,
        authorName: raw.authorName,
        relativeDate: raw.relativeDate,
        lane: raw.lane,
    };
};

const normalizeGraphResult = (raw: unknown): GitGraphResult | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.ok !== "boolean" ||
        typeof raw.message !== "string" ||
        !isNullableString(raw.root) ||
        !isNullableString(raw.branch) ||
        !Array.isArray(raw.commits)
    ) {
        return undefined;
    }
    return {
        ok: raw.ok,
        message: raw.message,
        root: raw.root,
        branch: raw.branch,
        commits: raw.commits
            .map(normalizeGraphCommit)
            .filter((commit): commit is GitGraphCommit => commit !== undefined),
    };
};

const normalizeActionResult = (raw: unknown): GitActionResult | undefined => {
    if (
        !isRecord(raw) ||
        typeof raw.ok !== "boolean" ||
        typeof raw.message !== "string"
    ) {
        return undefined;
    }
    return { ok: raw.ok, message: raw.message };
};

const normalizeCommitResult = (raw: unknown): GitCommitResult | undefined =>
    normalizeActionResult(raw);

const normalizeBranch = (raw: unknown): GitBranch | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.name !== "string" ||
        typeof raw.current !== "boolean" ||
        typeof raw.remote !== "boolean"
    ) {
        return undefined;
    }
    return { name: raw.name, current: raw.current, remote: raw.remote };
};

const normalizeBranchListResult = (
    raw: unknown,
): GitBranchListResult | undefined => {
    if (
        !isRecord(raw) ||
        typeof raw.ok !== "boolean" ||
        typeof raw.message !== "string" ||
        !isNullableString(raw.current) ||
        !Array.isArray(raw.branches)
    ) {
        return undefined;
    }
    return {
        ok: raw.ok,
        message: raw.message,
        current: raw.current,
        branches: raw.branches
            .map(normalizeBranch)
            .filter((branch): branch is GitBranch => branch !== undefined),
    };
};

const normalizeStashEntry = (raw: unknown): GitStashEntry | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        !isFiniteNumber(raw.index) ||
        typeof raw.selector !== "string" ||
        typeof raw.branch !== "string" ||
        typeof raw.message !== "string"
    ) {
        return undefined;
    }
    return {
        index: raw.index,
        selector: raw.selector,
        branch: raw.branch,
        message: raw.message,
    };
};

const normalizeStashListResult = (
    raw: unknown,
): GitStashListResult | undefined => {
    if (
        !isRecord(raw) ||
        typeof raw.ok !== "boolean" ||
        typeof raw.message !== "string" ||
        !Array.isArray(raw.stashes)
    ) {
        return undefined;
    }
    return {
        ok: raw.ok,
        message: raw.message,
        stashes: raw.stashes
            .map(normalizeStashEntry)
            .filter((stash): stash is GitStashEntry => stash !== undefined),
    };
};

const normalizeConflictFile = (raw: unknown): GitConflictFile | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.path !== "string" ||
        typeof raw.absolutePath !== "string" ||
        !Array.isArray(raw.stages)
    ) {
        return undefined;
    }
    const stages = raw.stages.filter(
        (stage): stage is "base" | "ours" | "theirs" =>
            stage === "base" || stage === "ours" || stage === "theirs",
    );
    return {
        path: raw.path,
        absolutePath: raw.absolutePath,
        stages,
    };
};

const normalizeConflictListResult = (
    raw: unknown,
): GitConflictListResult | undefined => {
    if (
        !isRecord(raw) ||
        typeof raw.ok !== "boolean" ||
        typeof raw.message !== "string" ||
        !Array.isArray(raw.conflicts)
    ) {
        return undefined;
    }
    return {
        ok: raw.ok,
        message: raw.message,
        conflicts: raw.conflicts
            .map(normalizeConflictFile)
            .filter(
                (conflict): conflict is GitConflictFile =>
                    conflict !== undefined,
            ),
    };
};

const normalizeWorktree = (raw: unknown): GitWorktree | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.path !== "string" ||
        !isNullableString(raw.branch) ||
        !isNullableString(raw.head) ||
        typeof raw.detached !== "boolean" ||
        typeof raw.bare !== "boolean" ||
        typeof raw.current !== "boolean"
    ) {
        return undefined;
    }
    return {
        path: raw.path,
        branch: raw.branch,
        head: raw.head,
        detached: raw.detached,
        bare: raw.bare,
        current: raw.current,
    };
};

const normalizeWorktreeListResult = (
    raw: unknown,
): GitWorktreeListResult | undefined => {
    if (
        !isRecord(raw) ||
        typeof raw.ok !== "boolean" ||
        typeof raw.message !== "string" ||
        !Array.isArray(raw.worktrees)
    ) {
        return undefined;
    }
    return {
        ok: raw.ok,
        message: raw.message,
        worktrees: raw.worktrees
            .map(normalizeWorktree)
            .filter((worktree): worktree is GitWorktree => worktree !== undefined),
    };
};

export const normalizeGitHostResult = (raw: unknown): GitApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The Git host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Git operation failed.";
    const result: GitApiHostResult = { ok: raw.ok, message };
    const status = normalizeStatusResult(raw.status);
    if (status) result.status = status;
    const diff = normalizeDiffResult(raw.diff);
    if (diff) result.diff = diff;
    if (typeof raw.fileBase === "string") result.fileBase = raw.fileBase;
    const blame = normalizeBlameResult(raw.blame);
    if (blame) result.blame = blame;
    const history = normalizeHistoryResult(raw.history);
    if (history) result.history = history;
    if (raw.commitDetail === null) {
        result.commitDetail = null;
    } else {
        const commitDetail = normalizeHistoryCommit(raw.commitDetail);
        if (commitDetail) result.commitDetail = commitDetail;
    }
    const commitDiff = normalizeCommitDiffResult(raw.commitDiff);
    if (commitDiff) result.commitDiff = commitDiff;
    const graph = normalizeGraphResult(raw.graph);
    if (graph) result.graph = graph;
    const action = normalizeActionResult(raw.action);
    if (action) result.action = action;
    const commit = normalizeCommitResult(raw.commit);
    if (commit) result.commit = commit;
    const branches = normalizeBranchListResult(raw.branches);
    if (branches) result.branches = branches;
    const stashes = normalizeStashListResult(raw.stashes);
    if (stashes) result.stashes = stashes;
    const conflicts = normalizeConflictListResult(raw.conflicts);
    if (conflicts) result.conflicts = conflicts;
    const worktrees = normalizeWorktreeListResult(raw.worktrees);
    if (worktrees) result.worktrees = worktrees;
    return result;
};
