/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type {
    GitBlameResult,
    GitBranchListResult,
    GitCommitDiffResult,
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
    GitApiHostRequest,
    GitApiHostResult,
} from "../../../../shared/git/extensionApi/gitApi";
import { createGitHost } from "./gitHost";

const RENDERER_ID = 51;
const STATUS: GitStatusResult = {
    isRepository: true,
    root: "/workspace",
    branch: "main",
    changes: [
        {
            path: "src/app.ts",
            absolutePath: "/workspace/src/app.ts",
            oldPath: null,
            indexState: "modified",
            worktreeState: "modified",
            staged: false,
            unstaged: true,
        },
    ],
    ignoredPaths: [],
};
const DIFF: GitDiffResult = {
    path: "/workspace/src/app.ts",
    diff: "@@ -1 +1 @@",
    binary: false,
};
const BLAME: GitBlameResult = {
    path: "/workspace/src/app.ts",
    lines: [
        {
            lineNumber: 1,
            hash: "abc",
            shortHash: "abc",
            authorName: "Gorden",
            authorEmail: "gorden@example.com",
            authorTime: 1,
            summary: "Initial",
        },
    ],
    messages: { abc: "Initial commit" },
};
const HISTORY: GitHistoryResult = {
    isRepository: true,
    root: "/workspace",
    branch: "main",
    commits: [],
};
const COMMIT: GitHistoryCommit = {
    hash: "abc123",
    shortHash: "abc123",
    subject: "Initial",
    authorName: "Gorden",
    authorEmail: "gorden@example.com",
    authorAvatarUrl: "",
    authorProfileUrl: "",
    date: "2026-12-28",
    relativeDate: "today",
    body: "Initial",
    files: [],
};
const COMMIT_DIFF: GitCommitDiffResult = {
    hash: "abc123",
    path: "src/app.ts",
    diff: "@@ -1 +1 @@",
    binary: false,
};
const GRAPH: GitGraphResult = {
    ok: true,
    message: "Loaded graph.",
    root: "/workspace",
    branch: "main",
    commits: [],
};
const BRANCHES: GitBranchListResult = {
    ok: true,
    message: "Listed branches.",
    current: "main",
    branches: [{ name: "main", current: true, remote: false }],
};
const STASHES: GitStashListResult = {
    ok: true,
    message: "Listed stashes.",
    stashes: [],
};
const CONFLICTS: GitConflictListResult = {
    ok: true,
    message: "Listed conflicts.",
    conflicts: [],
};
const WORKTREES: GitWorktreeListResult = {
    ok: true,
    message: "Listed worktrees.",
    worktrees: [],
};
const ACTION = { ok: true, message: "Done." };

const resultFor = (request: GitApiHostRequest): GitApiHostResult => {
    if (request.operation === "getStatus") {
        return { ok: true, message: "Loaded status.", status: STATUS };
    }
    if (request.operation === "getDiff") {
        return { ok: true, message: "Loaded diff.", diff: DIFF };
    }
    if (request.operation === "getFileBase") {
        return { ok: true, message: "Loaded base.", fileBase: "old" };
    }
    if (request.operation === "getBlame") {
        return { ok: true, message: "Loaded blame.", blame: BLAME };
    }
    if (request.operation === "getHistory") {
        return { ok: true, message: "Loaded history.", history: HISTORY };
    }
    if (request.operation === "getCommitDetail") {
        return { ok: true, message: "Loaded commit.", commitDetail: COMMIT };
    }
    if (request.operation === "getCommitDiff") {
        return { ok: true, message: "Loaded commit diff.", commitDiff: COMMIT_DIFF };
    }
    if (request.operation === "getGraph") {
        return { ok: true, message: "Loaded graph.", graph: GRAPH };
    }
    if (request.operation === "commit") {
        return { ok: true, message: "Committed.", commit: ACTION };
    }
    if (request.operation === "listBranches") {
        return { ok: true, message: "Listed branches.", branches: BRANCHES };
    }
    if (request.operation === "listStashes") {
        return { ok: true, message: "Listed stashes.", stashes: STASHES };
    }
    if (request.operation === "listConflicts") {
        return { ok: true, message: "Listed conflicts.", conflicts: CONFLICTS };
    }
    if (request.operation === "listWorktrees") {
        return { ok: true, message: "Listed worktrees.", worktrees: WORKTREES };
    }
    if (
        request.operation === "runAction" ||
        request.operation === "runBranchAction" ||
        request.operation === "runStashAction" ||
        request.operation === "resolveConflict" ||
        request.operation === "runWorktreeAction"
    ) {
        return { ok: true, message: "Ran action.", action: ACTION };
    }
    return { ok: true, message: "Opened Git UI." };
};

const createRespondingHost = () => {
    const requests: GitApiHostRequest[] = [];
    const host = createGitHost({
        sendToRenderer: (rendererId, request) => {
            expect(rendererId).toBe(RENDERER_ID);
            requests.push(request);
            queueMicrotask(() => {
                host.handleResult(rendererId, {
                    requestId: request.requestId,
                    result: resultFor(request),
                });
            });
            return true;
        },
    });
    return { host, requests };
};

describe("GitHost", () => {
    it("routes repository queries and returns normalized results", async () => {
        const { host, requests } = createRespondingHost();

        await expect(host.getStatus(RENDERER_ID, {})).resolves.toEqual(STATUS);
        await expect(
            host.getDiff(RENDERER_ID, {
                filePath: "src/app.ts",
                staged: true,
            }),
        ).resolves.toEqual(DIFF);
        await expect(
            host.getFileBase(RENDERER_ID, { filePath: "src/app.ts" }),
        ).resolves.toBe("old");
        await expect(
            host.getBlame(RENDERER_ID, { filePath: "src/app.ts" }),
        ).resolves.toEqual(BLAME);
        await expect(
            host.getHistory(RENDERER_ID, { filePath: "src/app.ts" }),
        ).resolves.toEqual(HISTORY);
        await expect(
            host.getCommitDetail(RENDERER_ID, { hash: "abc123" }),
        ).resolves.toEqual(COMMIT);
        await expect(
            host.getCommitDiff(RENDERER_ID, { hash: "abc123" }),
        ).resolves.toEqual(COMMIT_DIFF);
        await expect(host.getGraph(RENDERER_ID)).resolves.toEqual(GRAPH);

        expect(requests.map((request) => request.operation)).toEqual([
            "getStatus",
            "getDiff",
            "getFileBase",
            "getBlame",
            "getHistory",
            "getCommitDetail",
            "getCommitDiff",
            "getGraph",
        ]);
        expect(requests[1]).toMatchObject({
            operation: "getDiff",
            request: { filePath: "src/app.ts", staged: true },
        });
    });

    it("routes repository mutations and list operations", async () => {
        const { host } = createRespondingHost();

        await expect(
            host.runAction(RENDERER_ID, {
                filePath: "src/app.ts",
                action: "stage",
            }),
        ).resolves.toEqual(ACTION);
        await expect(
            host.commit(RENDERER_ID, { message: "feat: update" }),
        ).resolves.toEqual(ACTION);
        await expect(host.listBranches(RENDERER_ID)).resolves.toEqual(BRANCHES);
        await expect(
            host.runBranchAction(RENDERER_ID, {
                action: { type: "checkout", name: "main" },
            }),
        ).resolves.toEqual(ACTION);
        await expect(host.listStashes(RENDERER_ID)).resolves.toEqual(STASHES);
        await expect(
            host.runStashAction(RENDERER_ID, {
                action: { type: "create", message: "wip" },
            }),
        ).resolves.toEqual(ACTION);
        await expect(host.listConflicts(RENDERER_ID)).resolves.toEqual(CONFLICTS);
        await expect(
            host.resolveConflict(RENDERER_ID, {
                resolution: { type: "ours", path: "src/app.ts" },
            }),
        ).resolves.toEqual(ACTION);
        await expect(host.listWorktrees(RENDERER_ID)).resolves.toEqual(WORKTREES);
        await expect(
            host.runWorktreeAction(RENDERER_ID, {
                action: { type: "prune" },
            }),
        ).resolves.toEqual(ACTION);
    });

    it("routes Git UI open operations through the renderer bridge", async () => {
        const { host, requests } = createRespondingHost();

        await expect(host.openSourceControl(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened Git UI.",
        });
        await expect(
            host.openDiff(RENDERER_ID, { filePath: "src/app.ts" }),
        ).resolves.toEqual({ ok: true, message: "Opened Git UI." });
        await expect(host.openGraph(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened Git UI.",
        });
        await expect(host.openHistory(RENDERER_ID)).resolves.toEqual({
            ok: true,
            message: "Opened Git UI.",
        });
        expect(requests.map((request) => request.operation)).toEqual([
            "openSourceControl",
            "openDiff",
            "openGraph",
            "openHistory",
        ]);
        expect(requests[1]).toMatchObject({
            operation: "openDiff",
            request: { filePath: "src/app.ts" },
        });
    });

    it("rejects malformed requests before sending them to a renderer", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createGitHost({ sendToRenderer });

        await expect(
            host.getFileBase(RENDERER_ID, { filePath: "" }),
        ).resolves.toBe("");
        await expect(
            host.getDiff(RENDERER_ID, { filePath: "" }),
        ).resolves.toEqual({ path: "", diff: "", binary: false });
        await expect(
            host.runAction(RENDERER_ID, {
                filePath: "src/app.ts",
                action: "push",
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Git file action must be stage, unstage, or discard.",
        });
        await expect(
            host.runBranchAction(RENDERER_ID, {
                action: { type: "checkout", name: "" },
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Branch name is required.",
        });
        await expect(
            host.resolveConflict(RENDERER_ID, {
                resolution: { type: "ours", path: "" },
            }),
        ).resolves.toEqual({
            ok: false,
            message: "Conflict file path is required.",
        });
        await expect(
            host.commit(RENDERER_ID, { message: "  " }),
        ).resolves.toEqual({
            ok: false,
            message: "Git commit message is required.",
        });
        await expect(host.openDiff(RENDERER_ID, { filePath: "" })).resolves.toEqual(
            {
                ok: false,
                message: "Git file path cannot be empty.",
            },
        );
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("returns empty query defaults when no renderer answers", async () => {
        const host = createGitHost({ sendToRenderer: () => false });

        await expect(host.getStatus(RENDERER_ID, {})).resolves.toEqual({
            isRepository: false,
            root: null,
            branch: null,
            changes: [],
            ignoredPaths: [],
        });
        await expect(host.getHistory(RENDERER_ID)).resolves.toEqual({
            isRepository: false,
            root: null,
            branch: null,
            commits: [],
        });
        await expect(host.getCommitDetail(RENDERER_ID, { hash: "abc" })).resolves.toBeNull();
        await expect(host.getGraph(RENDERER_ID)).resolves.toEqual({
            ok: false,
            message: "No renderer window is available for Git.",
            root: null,
            branch: null,
            commits: [],
        });
    });
});
