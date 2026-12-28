/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Git API contract. Extensions describe Git queries, mutations, and UI opens
// with serializable values; Axon owns workspace capabilities, repository
// discovery, Git execution, and the concrete Source Control, diff, graph, and
// history surfaces. This package is separate from the extension lifecycle
// contract so Git ownership stays with its own API.

export type GitFileState =
    | "modified"
    | "added"
    | "deleted"
    | "renamed"
    | "copied"
    | "untracked"
    | "ignored"
    | "unknown";

export interface GitChange {
    path: string;
    absolutePath: string;
    oldPath: string | null;
    indexState: GitFileState;
    worktreeState: GitFileState;
    staged: boolean;
    unstaged: boolean;
}

export interface GitStatusResult {
    isRepository: boolean;
    root: string | null;
    branch: string | null;
    changes: GitChange[];
    ignoredPaths: string[];
    degraded?: boolean;
}

export interface GitDiffResult {
    path: string;
    diff: string;
    binary: boolean;
    baseContent?: string;
    currentContent?: string;
}

export interface GitBlameLine {
    lineNumber: number;
    hash: string;
    shortHash: string;
    authorName: string;
    authorEmail: string;
    authorAvatarUrl?: string;
    authorProfileUrl?: string;
    authorTime: number;
    summary: string;
}

export interface GitBlameResult {
    path: string | null;
    lines: GitBlameLine[];
    messages: Record<string, string>;
}

export interface GitActionResult {
    ok: boolean;
    message: string;
}

export interface GitCommitResult {
    ok: boolean;
    message: string;
}

export interface GitBranch {
    name: string;
    current: boolean;
    remote: boolean;
}

export interface GitBranchListResult {
    ok: boolean;
    message: string;
    current: string | null;
    branches: GitBranch[];
}

export type GitBranchAction =
    | { type: "checkout"; name: string }
    | { type: "create"; name: string; checkout?: boolean }
    | { type: "delete"; name: string; force?: boolean }
    | { type: "rename"; oldName: string; newName: string };

export interface GitStashEntry {
    index: number;
    selector: string;
    branch: string;
    message: string;
}

export interface GitStashListResult {
    ok: boolean;
    message: string;
    stashes: GitStashEntry[];
}

export type GitStashAction =
    | { type: "create"; message?: string; includeUntracked?: boolean }
    | { type: "apply"; selector: string }
    | { type: "pop"; selector: string }
    | { type: "drop"; selector: string };

export interface GitConflictFile {
    path: string;
    absolutePath: string;
    stages: Array<"base" | "ours" | "theirs">;
}

export interface GitConflictListResult {
    ok: boolean;
    message: string;
    conflicts: GitConflictFile[];
}

export type GitConflictResolution =
    | { type: "ours"; path: string }
    | { type: "theirs"; path: string }
    | { type: "markResolved"; path: string };

export interface GitWorktree {
    path: string;
    branch: string | null;
    head: string | null;
    detached: boolean;
    bare: boolean;
    current: boolean;
}

export interface GitWorktreeListResult {
    ok: boolean;
    message: string;
    worktrees: GitWorktree[];
}

export type GitWorktreeAction =
    | { type: "add"; path: string; branch?: string; createBranch?: string }
    | { type: "remove"; path: string; force?: boolean }
    | { type: "prune" };

export interface GitGraphCommit {
    hash: string;
    shortHash: string;
    parents: string[];
    refs: string[];
    subject: string;
    authorName: string;
    relativeDate: string;
    lane: number;
}

export interface GitGraphResult {
    ok: boolean;
    message: string;
    root: string | null;
    branch: string | null;
    commits: GitGraphCommit[];
}

export interface GitHistoryCommit {
    hash: string;
    shortHash: string;
    subject: string;
    authorName: string;
    authorEmail: string;
    authorAvatarUrl: string;
    authorProfileUrl: string;
    date: string;
    relativeDate: string;
    body: string;
    files: GitHistoryFile[];
}

export interface GitHistoryFile {
    path: string;
    absolutePath: string;
    oldPath: string | null;
    status: GitFileState;
}

export interface GitHistoryResult {
    isRepository: boolean;
    root: string | null;
    branch: string | null;
    commits: GitHistoryCommit[];
}

export interface GitCommitDiffResult {
    hash: string;
    path: string | null;
    diff: string;
    binary: boolean;
    baseContent?: string;
    currentContent?: string;
}

export type GitFileAction = "stage" | "unstage" | "discard";

export interface GitRootRequest {
    rootPath?: string;
}

export interface GitFileRequest extends GitRootRequest {
    filePath: string;
}

export interface GitDiffRequest extends GitFileRequest {
    staged?: boolean;
    untracked?: boolean;
}

export interface GitHistoryRequest extends GitRootRequest {
    filePath?: string;
}

export interface GitCommitDetailRequest extends GitRootRequest {
    hash: string;
}

export interface GitCommitDiffRequest extends GitCommitDetailRequest {
    filePath?: string;
    oldPath?: string;
}

export interface GitFileActionRequest extends GitFileRequest {
    action: GitFileAction;
}

export interface GitCommitChangesRequest extends GitRootRequest {
    message: string;
}

export interface GitBranchActionRequest extends GitRootRequest {
    action: GitBranchAction;
}

export interface GitStashActionRequest extends GitRootRequest {
    action: GitStashAction;
}

export interface GitConflictResolutionRequest extends GitRootRequest {
    resolution: GitConflictResolution;
}

export interface GitWorktreeActionRequest extends GitRootRequest {
    action: GitWorktreeAction;
}

export interface GitOpenDiffRequest {
    filePath?: string;
}

export interface GitRegistry {
    getStatus(request?: GitRootRequest): Promise<GitStatusResult>;
    getDiff(request: GitDiffRequest): Promise<GitDiffResult>;
    getFileBase(request: GitFileRequest): Promise<string>;
    getBlame(request: GitFileRequest): Promise<GitBlameResult>;
    getHistory(request?: GitHistoryRequest): Promise<GitHistoryResult>;
    getCommitDetail(
        request: GitCommitDetailRequest,
    ): Promise<GitHistoryCommit | null>;
    getCommitDiff(request: GitCommitDiffRequest): Promise<GitCommitDiffResult>;
    getGraph(request?: GitRootRequest): Promise<GitGraphResult>;
    runAction(request: GitFileActionRequest): Promise<GitActionResult>;
    commit(request: GitCommitChangesRequest): Promise<GitCommitResult>;
    listBranches(request?: GitRootRequest): Promise<GitBranchListResult>;
    runBranchAction(
        request: GitBranchActionRequest,
    ): Promise<GitActionResult>;
    listStashes(request?: GitRootRequest): Promise<GitStashListResult>;
    runStashAction(request: GitStashActionRequest): Promise<GitActionResult>;
    listConflicts(request?: GitRootRequest): Promise<GitConflictListResult>;
    resolveConflict(
        request: GitConflictResolutionRequest,
    ): Promise<GitActionResult>;
    listWorktrees(request?: GitRootRequest): Promise<GitWorktreeListResult>;
    runWorktreeAction(
        request: GitWorktreeActionRequest,
    ): Promise<GitActionResult>;
    openSourceControl(): Promise<GitActionResult>;
    openDiff(request?: GitOpenDiffRequest): Promise<GitActionResult>;
    openGraph(): Promise<GitActionResult>;
    openHistory(): Promise<GitActionResult>;
}
