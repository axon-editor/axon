/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    GitActionResult,
    GitBlameResult,
    GitBranchAction,
    GitBranchListResult,
    GitCommitDiffResult,
    GitCommitResult,
    GitConflictListResult,
    GitConflictResolution,
    GitDiffRequest,
    GitDiffResult,
    GitFileAction,
    GitFileRequest,
    GitGraphResult,
    GitHistoryCommit,
    GitHistoryRequest,
    GitHistoryResult,
    GitOpenDiffRequest,
    GitRootRequest,
    GitStashAction,
    GitStashListResult,
    GitStatusResult,
    GitWorktreeAction,
    GitWorktreeListResult,
} from "@axon/git-api";

export type {
    GitActionResult,
    GitBlameResult,
    GitBranchAction,
    GitBranchListResult,
    GitCommitDiffResult,
    GitCommitResult,
    GitConflictListResult,
    GitConflictResolution,
    GitDiffRequest,
    GitDiffResult,
    GitFileAction,
    GitFileRequest,
    GitGraphResult,
    GitHistoryCommit,
    GitHistoryRequest,
    GitHistoryResult,
    GitOpenDiffRequest,
    GitRootRequest,
    GitStashAction,
    GitStashListResult,
    GitStatusResult,
    GitWorktreeAction,
    GitWorktreeListResult,
};

export type GitApiHostPayload =
    | { operation: "getStatus"; request: GitRootRequest }
    | { operation: "getDiff"; request: GitDiffRequest }
    | { operation: "getFileBase"; request: GitFileRequest }
    | { operation: "getBlame"; request: GitFileRequest }
    | { operation: "getHistory"; request: GitHistoryRequest }
    | {
          operation: "getCommitDetail";
          request: { rootPath?: string; hash: string };
      }
    | {
          operation: "getCommitDiff";
          request: {
              rootPath?: string;
              hash: string;
              filePath?: string;
              oldPath?: string;
          };
      }
    | { operation: "getGraph"; request: GitRootRequest }
    | {
          operation: "runAction";
          request: { rootPath?: string; filePath: string; action: GitFileAction };
      }
    | {
          operation: "commit";
          request: { rootPath?: string; message: string };
      }
    | { operation: "listBranches"; request: GitRootRequest }
    | {
          operation: "runBranchAction";
          request: { rootPath?: string; action: GitBranchAction };
      }
    | { operation: "listStashes"; request: GitRootRequest }
    | {
          operation: "runStashAction";
          request: { rootPath?: string; action: GitStashAction };
      }
    | { operation: "listConflicts"; request: GitRootRequest }
    | {
          operation: "resolveConflict";
          request: { rootPath?: string; resolution: GitConflictResolution };
      }
    | { operation: "listWorktrees"; request: GitRootRequest }
    | {
          operation: "runWorktreeAction";
          request: { rootPath?: string; action: GitWorktreeAction };
      }
    | { operation: "openSourceControl" }
    | { operation: "openDiff"; request: GitOpenDiffRequest }
    | { operation: "openGraph" }
    | { operation: "openHistory" };

export type GitApiHostRequest = GitApiHostPayload & {
    requestId: string;
};

export interface GitApiHostResult {
    ok: boolean;
    message: string;
    status?: GitStatusResult;
    diff?: GitDiffResult;
    fileBase?: string;
    blame?: GitBlameResult;
    history?: GitHistoryResult;
    commitDetail?: GitHistoryCommit | null;
    commitDiff?: GitCommitDiffResult;
    graph?: GitGraphResult;
    action?: GitActionResult;
    commit?: GitCommitResult;
    branches?: GitBranchListResult;
    stashes?: GitStashListResult;
    conflicts?: GitConflictListResult;
    worktrees?: GitWorktreeListResult;
}

export interface GitApiHostResponse {
    requestId: string;
    result: GitApiHostResult;
}
