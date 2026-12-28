/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import { AXON_GIT_GRAPH_TAB_PATH } from "@axon-builtin-git/git/lib/gitGraphTab";
import type {
    GitApiHostRequest,
    GitApiHostResult,
} from "@axon-editor/shared/git/extensionApi/gitApi";
import {
    resolveGitFilePath,
    resolveGitRoot,
    type GitWorkspaceRoot,
} from "../model/gitApiModel";

interface UseGitApiHostOptions {
    activeFilePath: string | null;
    folderPath: string | null;
    handleFileSelect: (path: string) => void;
    refreshGitStatus: (options?: { silent?: boolean }) => Promise<void>;
    setDiffFilePath: (path: string | null) => void;
    setDiffOpen: (open: boolean) => void;
    setSidebarCollapsed: (collapsed: boolean) => void;
    setSidebarView: (view: "history") => void;
    setSourceControlOpen: (open: boolean) => void;
    workspaceRoots: GitWorkspaceRoot[];
    workspaceTrusted: boolean;
}

const ELECTRON_INVOKE_PREFIX =
    /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/;

const formatGitError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : fallback;
    return message.replace(ELECTRON_INVOKE_PREFIX, "");
};

export const useGitApiHost = ({
    activeFilePath,
    folderPath,
    handleFileSelect,
    refreshGitStatus,
    setDiffFilePath,
    setDiffOpen,
    setSidebarCollapsed,
    setSidebarView,
    setSourceControlOpen,
    workspaceRoots,
    workspaceTrusted,
}: UseGitApiHostOptions) => {
    const handleRequest = useCallback(
        async (request: GitApiHostRequest) => {
            const respond = (result: GitApiHostResult) => {
                // Main holds the extension promise open until this acknowledgement
                // arrives, so validation failures and thrown Git errors both report.
                window.axon.reportGitApiResult(request.requestId, result);
            };
            const fail = (message: string) => respond({ ok: false, message });

            const requireWorkspaceAccess = () => {
                if (!folderPath) {
                    fail("Open a workspace before using Git.");
                    return false;
                }
                if (!workspaceTrusted) {
                    fail("Git is disabled until this workspace is trusted.");
                    return false;
                }
                return true;
            };

            const resolveRootPath = (rawRootPath?: string) => {
                const resolved = resolveGitRoot(
                    rawRootPath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolved.ok) {
                    fail(resolved.message);
                    return null;
                }
                return resolved.path;
            };

            const resolveFilePath = (rawFilePath: string) => {
                const resolved = resolveGitFilePath(
                    rawFilePath,
                    folderPath,
                    workspaceRoots,
                );
                if (!resolved.ok) {
                    fail(resolved.message);
                    return null;
                }
                return resolved.path;
            };

            if (!requireWorkspaceAccess()) return;

            if (request.operation === "getStatus") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const status = await window.axon.getGitStatus(rootPath);
                    respond({
                        ok: true,
                        message: "Loaded Git status.",
                        status,
                    });
                } catch (error) {
                    fail(formatGitError(error, "Failed to load Git status."));
                }
                return;
            }

            if (request.operation === "getDiff") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                const filePath = resolveFilePath(request.request.filePath);
                if (!filePath) return;
                try {
                    const diff = await window.axon.getGitDiff(
                        rootPath,
                        filePath,
                        request.request.staged,
                        request.request.untracked,
                    );
                    respond({ ok: true, message: "Loaded Git diff.", diff });
                } catch (error) {
                    fail(formatGitError(error, "Failed to load Git diff."));
                }
                return;
            }

            if (request.operation === "getFileBase") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                const filePath = resolveFilePath(request.request.filePath);
                if (!filePath) return;
                try {
                    const fileBase = await window.axon.getGitFileBase(
                        rootPath,
                        filePath,
                    );
                    respond({
                        ok: true,
                        message: "Loaded Git file base.",
                        fileBase,
                    });
                } catch (error) {
                    fail(
                        formatGitError(error, "Failed to load Git file base."),
                    );
                }
                return;
            }

            if (request.operation === "getBlame") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                const filePath = resolveFilePath(request.request.filePath);
                if (!filePath) return;
                try {
                    const blame = await window.axon.getGitBlame(
                        rootPath,
                        filePath,
                    );
                    respond({ ok: true, message: "Loaded Git blame.", blame });
                } catch (error) {
                    fail(formatGitError(error, "Failed to load Git blame."));
                }
                return;
            }

            if (request.operation === "getHistory") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                const filePath = request.request.filePath
                    ? resolveFilePath(request.request.filePath)
                    : undefined;
                if (request.request.filePath && !filePath) return;
                try {
                    const history = await window.axon.getGitHistory(
                        rootPath,
                        filePath ?? null,
                    );
                    respond({
                        ok: true,
                        message: "Loaded Git history.",
                        history,
                    });
                } catch (error) {
                    fail(formatGitError(error, "Failed to load Git history."));
                }
                return;
            }

            if (request.operation === "getCommitDetail") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const commitDetail = await window.axon.getGitCommitDetail(
                        rootPath,
                        request.request.hash,
                    );
                    respond({
                        ok: true,
                        message: "Loaded Git commit.",
                        commitDetail,
                    });
                } catch (error) {
                    fail(
                        formatGitError(error, "Failed to load Git commit."),
                    );
                }
                return;
            }

            if (request.operation === "getCommitDiff") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                const filePath = request.request.filePath
                    ? resolveFilePath(request.request.filePath)
                    : undefined;
                if (request.request.filePath && !filePath) return;
                const oldPath = request.request.oldPath
                    ? resolveFilePath(request.request.oldPath)
                    : undefined;
                if (request.request.oldPath && !oldPath) return;
                try {
                    const commitDiff = await window.axon.getGitCommitDiff(
                        rootPath,
                        request.request.hash,
                        filePath ?? null,
                        oldPath ?? null,
                    );
                    respond({
                        ok: true,
                        message: "Loaded Git commit diff.",
                        commitDiff,
                    });
                } catch (error) {
                    fail(
                        formatGitError(
                            error,
                            "Failed to load Git commit diff.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "getGraph") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const graph = await window.axon.getGitGraph(rootPath);
                    respond({
                        ok: true,
                        message: graph.message || "Loaded Git graph.",
                        graph,
                    });
                } catch (error) {
                    fail(formatGitError(error, "Failed to load Git graph."));
                }
                return;
            }

            if (request.operation === "runAction") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                const filePath = resolveFilePath(request.request.filePath);
                if (!filePath) return;
                try {
                    const action = await window.axon.runGitAction(
                        rootPath,
                        filePath,
                        request.request.action,
                    );
                    respond({
                        ok: true,
                        message: "Ran Git action.",
                        action,
                    });
                } catch (error) {
                    fail(formatGitError(error, "Failed to run Git action."));
                }
                return;
            }

            if (request.operation === "commit") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const commit = await window.axon.commitGitChanges(
                        rootPath,
                        request.request.message,
                    );
                    respond({
                        ok: true,
                        message: "Committed Git changes.",
                        commit,
                    });
                } catch (error) {
                    fail(formatGitError(error, "Failed to commit Git changes."));
                }
                return;
            }

            if (request.operation === "listBranches") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const branches =
                        await window.axon.listGitBranches(rootPath);
                    respond({
                        ok: true,
                        message: "Listed Git branches.",
                        branches,
                    });
                } catch (error) {
                    fail(
                        formatGitError(error, "Failed to list Git branches."),
                    );
                }
                return;
            }

            if (request.operation === "runBranchAction") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const action = await window.axon.runGitBranchAction(
                        rootPath,
                        request.request.action,
                    );
                    respond({
                        ok: true,
                        message: "Ran Git branch action.",
                        action,
                    });
                } catch (error) {
                    fail(
                        formatGitError(
                            error,
                            "Failed to run Git branch action.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "listStashes") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const stashes = await window.axon.listGitStashes(rootPath);
                    respond({
                        ok: true,
                        message: "Listed Git stashes.",
                        stashes,
                    });
                } catch (error) {
                    fail(formatGitError(error, "Failed to list Git stashes."));
                }
                return;
            }

            if (request.operation === "runStashAction") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const action = await window.axon.runGitStashAction(
                        rootPath,
                        request.request.action,
                    );
                    respond({
                        ok: true,
                        message: "Ran Git stash action.",
                        action,
                    });
                } catch (error) {
                    fail(
                        formatGitError(
                            error,
                            "Failed to run Git stash action.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "listConflicts") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const conflicts =
                        await window.axon.listGitConflicts(rootPath);
                    respond({
                        ok: true,
                        message: "Listed Git conflicts.",
                        conflicts,
                    });
                } catch (error) {
                    fail(
                        formatGitError(error, "Failed to list Git conflicts."),
                    );
                }
                return;
            }

            if (request.operation === "resolveConflict") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                const conflictPath = resolveFilePath(
                    request.request.resolution.path,
                );
                if (!conflictPath) return;
                try {
                    const action = await window.axon.resolveGitConflict(
                        rootPath,
                        {
                            ...request.request.resolution,
                            path: conflictPath,
                        },
                    );
                    respond({
                        ok: true,
                        message: "Resolved Git conflict.",
                        action,
                    });
                } catch (error) {
                    fail(
                        formatGitError(
                            error,
                            "Failed to resolve Git conflict.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "listWorktrees") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const worktrees =
                        await window.axon.listGitWorktrees(rootPath);
                    respond({
                        ok: true,
                        message: "Listed Git worktrees.",
                        worktrees,
                    });
                } catch (error) {
                    fail(
                        formatGitError(error, "Failed to list Git worktrees."),
                    );
                }
                return;
            }

            if (request.operation === "runWorktreeAction") {
                const rootPath = resolveRootPath(request.request.rootPath);
                if (!rootPath) return;
                try {
                    const action = await window.axon.runGitWorktreeAction(
                        rootPath,
                        request.request.action,
                    );
                    respond({
                        ok: true,
                        message: "Ran Git worktree action.",
                        action,
                    });
                } catch (error) {
                    fail(
                        formatGitError(
                            error,
                            "Failed to run Git worktree action.",
                        ),
                    );
                }
                return;
            }

            if (request.operation === "openSourceControl") {
                setSourceControlOpen(true);
                respond({
                    ok: true,
                    message: "Opened Source Control.",
                });
                return;
            }

            if (request.operation === "openDiff") {
                const requestedPath =
                    request.request.filePath ?? activeFilePath;
                if (!requestedPath) {
                    fail(
                        "Open a file or pass a filePath before comparing Git changes.",
                    );
                    return;
                }
                const filePath = resolveFilePath(requestedPath);
                if (!filePath) return;
                setDiffFilePath(filePath);
                setDiffOpen(true);
                respond({
                    ok: true,
                    message: `Opened diff for ${filePath}.`,
                });
                return;
            }

            if (request.operation === "openGraph") {
                handleFileSelect(AXON_GIT_GRAPH_TAB_PATH);
                respond({
                    ok: true,
                    message: "Opened Git Graph.",
                });
                return;
            }

            setSidebarCollapsed(false);
            setSidebarView("history");
            void refreshGitStatus({ silent: true });
            respond({
                ok: true,
                message: "Opened Git History.",
            });
        },
        [
            activeFilePath,
            folderPath,
            handleFileSelect,
            refreshGitStatus,
            setDiffFilePath,
            setDiffOpen,
            setSidebarCollapsed,
            setSidebarView,
            setSourceControlOpen,
            workspaceRoots,
            workspaceTrusted,
        ],
    );

    useEffect(() => {
        const cleanup = window.axon.onGitApiRequest((request) => {
            // Keep the IPC listener synchronous while async Git queries and
            // mutations report their acknowledgement later.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);
};
