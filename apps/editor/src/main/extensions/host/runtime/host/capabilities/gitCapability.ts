/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type { GitRegistry } from "@axon/git-api";
import { getGitHost } from "../../../../../git/api/host/gitHost";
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
} from "../../../../../git/api/model/gitApiNormalizers";

export const createGitCapability = (
    currentRendererId: () => number | null,
): GitRegistry => ({
    async getStatus(request) {
        const gitHost = getGitHost();
        if (!gitHost) return emptyGitStatusResult();
        return gitHost.getStatus(currentRendererId(), request);
    },
    async getDiff(request) {
        const gitHost = getGitHost();
        if (!gitHost) return emptyGitDiffResult(request.filePath);
        return gitHost.getDiff(currentRendererId(), request);
    },
    async getFileBase(request) {
        const gitHost = getGitHost();
        if (!gitHost) return "";
        return gitHost.getFileBase(currentRendererId(), request);
    },
    async getBlame(request) {
        const gitHost = getGitHost();
        if (!gitHost) return emptyGitBlameResult();
        return gitHost.getBlame(currentRendererId(), request);
    },
    async getHistory(request) {
        const gitHost = getGitHost();
        if (!gitHost) return emptyGitHistoryResult();
        return gitHost.getHistory(currentRendererId(), request);
    },
    async getCommitDetail(request) {
        const gitHost = getGitHost();
        if (!gitHost) return null;
        return gitHost.getCommitDetail(currentRendererId(), request);
    },
    async getCommitDiff(request) {
        const gitHost = getGitHost();
        if (!gitHost) return emptyGitCommitDiffResult(request.hash);
        return gitHost.getCommitDiff(currentRendererId(), request);
    },
    async getGraph(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitGraphResult("The Git host is not configured.");
        }
        return gitHost.getGraph(currentRendererId(), request);
    },
    async runAction(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.runAction(currentRendererId(), request);
    },
    async commit(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitCommitResult("The Git host is not configured.");
        }
        return gitHost.commit(currentRendererId(), request);
    },
    async listBranches(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitBranchListResult(
                "The Git host is not configured.",
            );
        }
        return gitHost.listBranches(currentRendererId(), request);
    },
    async runBranchAction(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.runBranchAction(currentRendererId(), request);
    },
    async listStashes(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitStashListResult("The Git host is not configured.");
        }
        return gitHost.listStashes(currentRendererId(), request);
    },
    async runStashAction(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.runStashAction(currentRendererId(), request);
    },
    async listConflicts(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitConflictListResult(
                "The Git host is not configured.",
            );
        }
        return gitHost.listConflicts(currentRendererId(), request);
    },
    async resolveConflict(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.resolveConflict(currentRendererId(), request);
    },
    async listWorktrees(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitWorktreeListResult(
                "The Git host is not configured.",
            );
        }
        return gitHost.listWorktrees(currentRendererId(), request);
    },
    async runWorktreeAction(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.runWorktreeAction(currentRendererId(), request);
    },
    async openSourceControl() {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.openSourceControl(currentRendererId());
    },
    async openDiff(request) {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.openDiff(currentRendererId(), request);
    },
    async openGraph() {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.openGraph(currentRendererId());
    },
    async openHistory() {
        const gitHost = getGitHost();
        if (!gitHost) {
            return emptyGitActionResult("The Git host is not configured.");
        }
        return gitHost.openHistory(currentRendererId());
    },
});
