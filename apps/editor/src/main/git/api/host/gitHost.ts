/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    GitActionResult,
    GitBlameResult,
    GitBranchListResult,
    GitCommitDiffResult,
    GitCommitResult,
    GitConflictListResult,
    GitDiffResult,
    GitGraphResult,
    GitHistoryCommit,
    GitHistoryResult,
    GitStatusResult,
    GitStashListResult,
    GitWorktreeListResult,
} from "@axon/git-api";
import type {
    GitApiHostPayload,
    GitApiHostRequest,
    GitApiHostResult,
} from "../../../../shared/git/extensionApi/gitApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    emptyGitActionResult,
    emptyGitBlameResult,
    emptyGitBranchListResult,
    emptyGitCommitDiffResult,
    emptyGitCommitResult,
    emptyGitConflictListResult,
    emptyGitDiffResult,
    emptyGitGraphResult,
    emptyGitHistoryResult,
    emptyGitStatusResult,
    emptyGitStashListResult,
    emptyGitWorktreeListResult,
    normalizeGitHostResult,
} from "../model/gitApiNormalizers";
import {
    normalizeBranchActionRequest,
    normalizeCommitDetailRequest,
    normalizeCommitDiffRequest,
    normalizeCommitRequest,
    normalizeConflictResolutionRequest,
    normalizeDiffRequest,
    normalizeFileActionRequest,
    normalizeFileRequest,
    normalizeHistoryRequest,
    normalizeOpenDiffRequest,
    normalizeRootRequest,
    normalizeStashActionRequest,
    normalizeWorktreeActionRequest,
} from "../model/gitApiRequestNormalizers";

const GIT_REQUEST_TIMEOUT_MS = 30_000;

export interface GitHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: GitApiHostRequest,
    ) => boolean;
}

export interface GitHost {
    getStatus(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitStatusResult>;
    getDiff(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitDiffResult>;
    getFileBase(rendererId: number | null, request: unknown): Promise<string>;
    getBlame(rendererId: number | null, request: unknown): Promise<GitBlameResult>;
    getHistory(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitHistoryResult>;
    getCommitDetail(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitHistoryCommit | null>;
    getCommitDiff(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitCommitDiffResult>;
    getGraph(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitGraphResult>;
    runAction(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitActionResult>;
    commit(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitCommitResult>;
    listBranches(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitBranchListResult>;
    runBranchAction(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitActionResult>;
    listStashes(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitStashListResult>;
    runStashAction(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitActionResult>;
    listConflicts(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitConflictListResult>;
    resolveConflict(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitActionResult>;
    listWorktrees(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitWorktreeListResult>;
    runWorktreeAction(
        rendererId: number | null,
        request: unknown,
    ): Promise<GitActionResult>;
    openSourceControl(rendererId: number | null): Promise<GitActionResult>;
    openDiff(
        rendererId: number | null,
        request?: unknown,
    ): Promise<GitActionResult>;
    openGraph(rendererId: number | null): Promise<GitActionResult>;
    openHistory(rendererId: number | null): Promise<GitActionResult>;
    handleResult(rendererId: number, payload: unknown): void;
}

export const createGitHost = (deps: GitHostDependencies): GitHost => {
    const bridge = createRendererRequestHost<GitApiHostPayload, GitApiHostResult>(
        {
            timeoutMs: GIT_REQUEST_TIMEOUT_MS,
            timeoutMessage: "The Git host did not respond in time.",
            unavailableMessage: "No renderer window is available for Git.",
            createRequestId: randomUUID,
            createFailureResult: (message) => ({ ok: false, message }),
            normalizeResult: normalizeGitHostResult,
            send: (rendererId, requestId, payload) => {
                // The payload carries the operation and validated Git request.
                // The bridge only adds the correlation id the renderer echoes.
                return deps.sendToRenderer(rendererId, {
                    ...payload,
                    requestId,
                } as GitApiHostRequest);
            },
        },
    );

    const request = (rendererId: number | null, payload: GitApiHostPayload) =>
        bridge.request(rendererId, payload);

    const getStatus = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitStatusResult> => {
        const normalized = normalizeRootRequest(rawRequest);
        if (!normalized.ok) return emptyGitStatusResult();
        const result = await request(rendererId, {
            operation: "getStatus",
            request: normalized.request,
        });
        return result.ok && result.status
            ? result.status
            : emptyGitStatusResult();
    };

    const getDiff = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitDiffResult> => {
        const normalized = normalizeDiffRequest(rawRequest);
        if (!normalized.ok) return emptyGitDiffResult();
        const result = await request(rendererId, {
            operation: "getDiff",
            request: normalized.request,
        });
        return result.ok && result.diff
            ? result.diff
            : emptyGitDiffResult(normalized.request.filePath);
    };

    const getFileBase = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<string> => {
        const normalized = normalizeFileRequest(rawRequest);
        if (!normalized.ok) return "";
        const result = await request(rendererId, {
            operation: "getFileBase",
            request: normalized.request,
        });
        return result.ok ? (result.fileBase ?? "") : "";
    };

    const getBlame = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitBlameResult> => {
        const normalized = normalizeFileRequest(rawRequest);
        if (!normalized.ok) return emptyGitBlameResult();
        const result = await request(rendererId, {
            operation: "getBlame",
            request: normalized.request,
        });
        return result.ok && result.blame
            ? result.blame
            : emptyGitBlameResult();
    };

    const getHistory = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitHistoryResult> => {
        const normalized = normalizeHistoryRequest(rawRequest);
        if (!normalized.ok) return emptyGitHistoryResult();
        const result = await request(rendererId, {
            operation: "getHistory",
            request: normalized.request,
        });
        return result.ok && result.history
            ? result.history
            : emptyGitHistoryResult();
    };

    const getCommitDetail = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitHistoryCommit | null> => {
        const normalized = normalizeCommitDetailRequest(rawRequest);
        if (!normalized.ok) return null;
        const result = await request(rendererId, {
            operation: "getCommitDetail",
            request: normalized.request,
        });
        return result.ok ? (result.commitDetail ?? null) : null;
    };

    const getCommitDiff = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitCommitDiffResult> => {
        const normalized = normalizeCommitDiffRequest(rawRequest);
        if (!normalized.ok) return emptyGitCommitDiffResult("");
        const result = await request(rendererId, {
            operation: "getCommitDiff",
            request: normalized.request,
        });
        return result.ok && result.commitDiff
            ? result.commitDiff
            : emptyGitCommitDiffResult(normalized.request.hash);
    };

    const getGraph = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitGraphResult> => {
        const normalized = normalizeRootRequest(rawRequest);
        if (!normalized.ok) return emptyGitGraphResult(normalized.message);
        const result = await request(rendererId, {
            operation: "getGraph",
            request: normalized.request,
        });
        return (
            result.graph ??
            emptyGitGraphResult(result.message || "Git graph failed.")
        );
    };

    const runAction = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitActionResult> => {
        const normalized = normalizeFileActionRequest(rawRequest);
        if (!normalized.ok) return emptyGitActionResult(normalized.message);
        const result = await request(rendererId, {
            operation: "runAction",
            request: normalized.request,
        });
        return (
            result.action ??
            emptyGitActionResult(result.message || "Git action failed.")
        );
    };

    const commit = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitCommitResult> => {
        const normalized = normalizeCommitRequest(rawRequest);
        if (!normalized.ok) return emptyGitCommitResult(normalized.message);
        const result = await request(rendererId, {
            operation: "commit",
            request: normalized.request,
        });
        return (
            result.commit ??
            emptyGitCommitResult(result.message || "Git commit failed.")
        );
    };

    const listBranches = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitBranchListResult> => {
        const normalized = normalizeRootRequest(rawRequest);
        if (!normalized.ok) return emptyGitBranchListResult(normalized.message);
        const result = await request(rendererId, {
            operation: "listBranches",
            request: normalized.request,
        });
        return (
            result.branches ??
            emptyGitBranchListResult(result.message || "Git branches failed.")
        );
    };

    const runBranchAction = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitActionResult> => {
        const normalized = normalizeBranchActionRequest(rawRequest);
        if (!normalized.ok) return emptyGitActionResult(normalized.message);
        const result = await request(rendererId, {
            operation: "runBranchAction",
            request: normalized.request,
        });
        return (
            result.action ??
            emptyGitActionResult(result.message || "Git branch action failed.")
        );
    };

    const listStashes = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitStashListResult> => {
        const normalized = normalizeRootRequest(rawRequest);
        if (!normalized.ok) return emptyGitStashListResult(normalized.message);
        const result = await request(rendererId, {
            operation: "listStashes",
            request: normalized.request,
        });
        return (
            result.stashes ??
            emptyGitStashListResult(result.message || "Git stashes failed.")
        );
    };

    const runStashAction = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitActionResult> => {
        const normalized = normalizeStashActionRequest(rawRequest);
        if (!normalized.ok) return emptyGitActionResult(normalized.message);
        const result = await request(rendererId, {
            operation: "runStashAction",
            request: normalized.request,
        });
        return (
            result.action ??
            emptyGitActionResult(result.message || "Git stash action failed.")
        );
    };

    const listConflicts = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitConflictListResult> => {
        const normalized = normalizeRootRequest(rawRequest);
        if (!normalized.ok) return emptyGitConflictListResult(normalized.message);
        const result = await request(rendererId, {
            operation: "listConflicts",
            request: normalized.request,
        });
        return (
            result.conflicts ??
            emptyGitConflictListResult(result.message || "Git conflicts failed.")
        );
    };

    const resolveConflict = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitActionResult> => {
        const normalized = normalizeConflictResolutionRequest(rawRequest);
        if (!normalized.ok) return emptyGitActionResult(normalized.message);
        const result = await request(rendererId, {
            operation: "resolveConflict",
            request: normalized.request,
        });
        return (
            result.action ??
            emptyGitActionResult(
                result.message || "Git conflict resolution failed.",
            )
        );
    };

    const listWorktrees = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitWorktreeListResult> => {
        const normalized = normalizeRootRequest(rawRequest);
        if (!normalized.ok) return emptyGitWorktreeListResult(normalized.message);
        const result = await request(rendererId, {
            operation: "listWorktrees",
            request: normalized.request,
        });
        return (
            result.worktrees ??
            emptyGitWorktreeListResult(result.message || "Git worktrees failed.")
        );
    };

    const runWorktreeAction = async (
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<GitActionResult> => {
        const normalized = normalizeWorktreeActionRequest(rawRequest);
        if (!normalized.ok) return emptyGitActionResult(normalized.message);
        const result = await request(rendererId, {
            operation: "runWorktreeAction",
            request: normalized.request,
        });
        return (
            result.action ??
            emptyGitActionResult(result.message || "Git worktree action failed.")
        );
    };

    const openSourceControl = async (
        rendererId: number | null,
    ): Promise<GitActionResult> => {
        const result = await request(rendererId, {
            operation: "openSourceControl",
        });
        return { ok: result.ok, message: result.message };
    };

    const openDiff = async (
        rendererId: number | null,
        rawRequest?: unknown,
    ): Promise<GitActionResult> => {
        const normalized = normalizeOpenDiffRequest(rawRequest);
        if (!normalized.ok) return emptyGitActionResult(normalized.message);
        const result = await request(rendererId, {
            operation: "openDiff",
            request: normalized.request,
        });
        return { ok: result.ok, message: result.message };
    };

    const openGraph = async (
        rendererId: number | null,
    ): Promise<GitActionResult> => {
        const result = await request(rendererId, { operation: "openGraph" });
        return { ok: result.ok, message: result.message };
    };

    const openHistory = async (
        rendererId: number | null,
    ): Promise<GitActionResult> => {
        const result = await request(rendererId, { operation: "openHistory" });
        return { ok: result.ok, message: result.message };
    };

    return {
        getStatus,
        getDiff,
        getFileBase,
        getBlame,
        getHistory,
        getCommitDetail,
        getCommitDiff,
        getGraph,
        runAction,
        commit,
        listBranches,
        runBranchAction,
        listStashes,
        runStashAction,
        listConflicts,
        resolveConflict,
        listWorktrees,
        runWorktreeAction,
        openSourceControl,
        openDiff,
        openGraph,
        openHistory,
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
    };
};

let configuredGitHost: GitHost | null = null;

export const configureGitHost = (host: GitHost | null) => {
    configuredGitHost = host;
};

export const getGitHost = () => configuredGitHost;
