/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ipcHandlers = new Map<string, (...args: any[]) => unknown>();
const gitMocks = vi.hoisted(() => ({
    commitGitChanges: vi.fn(),
    findGitRepositoryRoot: vi.fn(),
    getGitCommitDiff: vi.fn(),
    getGitDiff: vi.fn(),
    getGitFileBase: vi.fn(),
    getGitHistory: vi.fn(),
    getGitStatus: vi.fn(),
    listGitBranches: vi.fn(),
    listGitStashes: vi.fn(),
    runGitAction: vi.fn(),
    runGitBranchAction: vi.fn(),
    runGitStashAction: vi.fn(),
}));
const advancedGitMocks = vi.hoisted(() => ({
    getGitCommitDetail: vi.fn(),
    getGitGraph: vi.fn(),
    listGitConflicts: vi.fn(),
    listGitWorktrees: vi.fn(),
    resolveGitConflict: vi.fn(),
    runGitWorktreeAction: vi.fn(),
}));
const blameMocks = vi.hoisted(() => ({
    getGitBlame: vi.fn(),
}));

vi.mock("electron", () => ({
    BrowserWindow: { fromWebContents: vi.fn(() => null) },
    app: { getPath: vi.fn(() => process.cwd()) },
    dialog: { showOpenDialog: vi.fn() },
    ipcMain: {
        handle: vi.fn(
            (channel: string, handler: (...args: any[]) => unknown) => {
                ipcHandlers.set(channel, handler);
            },
        ),
    },
}));
vi.mock("../core/git", () => gitMocks);
vi.mock("../core/advancedGit", () => advancedGitMocks);
vi.mock("../blame/blame", () => blameMocks);
vi.mock("../clone/clone", () => ({
    cloneGitRepository: vi.fn(),
    validateGitCloneRepositoryUrl: vi.fn(),
}));

import { registerGitHandlers } from "./handlers";

function createDependencies() {
    return {
        authorizeWorkspaceRoot: vi.fn(),
        authorizeKnownWorkspaceRoot: vi.fn(
            (_rendererId: number, folderPath: string) => folderPath,
        ),
        assertWorkspaceRoot: vi.fn(
            (_rendererId: number, folderPath: string) => folderPath,
        ),
        assertGitRepositoryRoot: vi.fn(
            (
                _rendererId: number,
                _workspaceRoot: string,
                repositoryRoot: string,
            ) => repositoryRoot,
        ),
        assertGitRepositoryPath: vi.fn(
            (
                _rendererId: number,
                _workspaceRoot: string,
                _repositoryRoot: string,
                filePath: string,
            ) => filePath,
        ),
        authorizeReadOnlyFile: vi.fn(
            (_rendererId: number, filePath: string) => filePath,
        ),
    };
}

function createEvent(rendererId: number) {
    return {
        sender: {
            id: rendererId,
            once: vi.fn(),
        },
    };
}

describe("Git IPC capabilities", () => {
    beforeEach(() => {
        ipcHandlers.clear();
        vi.clearAllMocks();
        gitMocks.findGitRepositoryRoot.mockResolvedValue(process.cwd());
    });

    it("stops an unauthorized repository request before invoking Git", async () => {
        const dependencies = createDependencies();
        dependencies.assertWorkspaceRoot.mockImplementation(() => {
            throw new Error("workspace not authorized");
        });
        dependencies.authorizeKnownWorkspaceRoot.mockImplementation(() => {
            throw new Error("workspace not approved");
        });
        registerGitHandlers(dependencies);

        await expect(
            ipcHandlers.get("git:status")!(createEvent(9), process.cwd()),
        ).rejects.toThrow("workspace not approved");
        expect(gitMocks.getGitStatus).not.toHaveBeenCalled();
    });

    it("re-authorizes an approved root when the renderer capability is missing", async () => {
        const dependencies = createDependencies();
        dependencies.assertWorkspaceRoot.mockImplementation(() => {
            throw new Error("workspace not authorized");
        });
        gitMocks.getGitStatus.mockResolvedValue({
            isRepository: true,
            root: process.cwd(),
            branch: "main",
            changes: [],
            ignoredPaths: [],
        });
        registerGitHandlers(dependencies);

        await ipcHandlers.get("git:status")!(createEvent(13), process.cwd());

        expect(dependencies.authorizeKnownWorkspaceRoot).toHaveBeenCalledWith(
            13,
            process.cwd(),
        );
        expect(gitMocks.getGitStatus).toHaveBeenCalledWith(process.cwd());
    });

    it("resolves repository-relative paths against a parent Git root", async () => {
        const dependencies = createDependencies();
        gitMocks.getGitDiff.mockResolvedValue({
            path: "apps/editor/package.json",
            diff: "",
        });
        registerGitHandlers(dependencies);
        const repositoryRoot = path.resolve(process.cwd(), "..", "..");
        const workspaceRoot = path.join(repositoryRoot, "services", "core");
        const changedPath = "apps/editor/package.json";
        gitMocks.findGitRepositoryRoot.mockResolvedValue(repositoryRoot);

        await ipcHandlers.get("git:diff")!(
            createEvent(10),
            workspaceRoot,
            changedPath,
            false,
            false,
        );

        expect(dependencies.assertGitRepositoryRoot).toHaveBeenCalledWith(
            10,
            workspaceRoot,
            repositoryRoot,
        );
        expect(dependencies.assertGitRepositoryPath).toHaveBeenCalledWith(
            10,
            workspaceRoot,
            repositoryRoot,
            path.join(repositoryRoot, changedPath),
        );
        expect(gitMocks.getGitDiff).toHaveBeenCalledWith(
            repositoryRoot,
            path.join(repositoryRoot, changedPath),
            false,
            false,
            repositoryRoot,
        );
    });

    it("rediscovers a repository after the root cache expires", async () => {
        const dependencies = createDependencies();
        const repositoryRoot = process.cwd();
        gitMocks.findGitRepositoryRoot.mockResolvedValue(repositoryRoot);
        gitMocks.getGitDiff.mockResolvedValue({ path: "a.ts", diff: "" });
        registerGitHandlers(dependencies);
        const now = vi.spyOn(Date, "now").mockReturnValue(1_000);

        try {
            await ipcHandlers.get("git:diff")!(
                createEvent(14),
                repositoryRoot,
                "a.ts",
                false,
                false,
            );
            await ipcHandlers.get("git:diff")!(
                createEvent(14),
                repositoryRoot,
                "a.ts",
                false,
                false,
            );
            expect(gitMocks.findGitRepositoryRoot).toHaveBeenCalledTimes(1);

            now.mockReturnValue(1_000 + 6_000);
            await ipcHandlers.get("git:diff")!(
                createEvent(14),
                repositoryRoot,
                "a.ts",
                false,
                false,
            );
            expect(gitMocks.findGitRepositoryRoot).toHaveBeenCalledTimes(2);
        } finally {
            now.mockRestore();
        }
    });

    it("grants exact changed files read-only access without approving the parent folder", async () => {
        const dependencies = createDependencies();
        const repositoryRoot = path.resolve(process.cwd(), "..", "..");
        const workspaceRoot = path.join(repositoryRoot, "services", "core");
        const changedFile = path.join(
            repositoryRoot,
            "apps",
            "editor",
            "main.ts",
        );
        gitMocks.getGitStatus.mockResolvedValue({
            isRepository: true,
            root: repositoryRoot,
            branch: "main",
            changes: [
                {
                    path: "apps/editor/main.ts",
                    absolutePath: changedFile,
                    oldPath: null,
                    indexState: "modified",
                    worktreeState: "modified",
                    staged: false,
                    unstaged: true,
                },
            ],
            ignoredPaths: [],
        });
        registerGitHandlers(dependencies);

        await ipcHandlers.get("git:status")!(createEvent(12), workspaceRoot);

        expect(dependencies.authorizeReadOnlyFile).toHaveBeenCalledWith(
            12,
            changedFile,
        );
        expect(dependencies.authorizeWorkspaceRoot).not.toHaveBeenCalledWith(
            12,
            repositoryRoot,
            expect.anything(),
        );
    });

    it("refuses an add-worktree path that did not come from the native picker", async () => {
        const dependencies = createDependencies();
        registerGitHandlers(dependencies);

        const result = await ipcHandlers.get("git:worktreeAction")!(
            createEvent(11),
            process.cwd(),
            { type: "add", path: process.cwd() },
        );

        expect(result).toEqual(
            expect.objectContaining({
                ok: false,
                message: expect.stringContaining("native picker"),
            }),
        );
        expect(advancedGitMocks.runGitWorktreeAction).not.toHaveBeenCalled();
    });

    it("answers blame with an empty result outside a Git repository instead of rejecting", async () => {
        const dependencies = createDependencies();
        gitMocks.findGitRepositoryRoot.mockResolvedValue(null);
        registerGitHandlers(dependencies);

        const result = await ipcHandlers.get("git:blame")!(
            createEvent(13),
            process.cwd(),
            path.join(process.cwd(), "main.ts"),
        );

        expect(result).toEqual({ path: null, lines: [], messages: {} });
        expect(blameMocks.getGitBlame).not.toHaveBeenCalled();
    });

    it("answers diff with an empty result outside a Git repository", async () => {
        const dependencies = createDependencies();
        gitMocks.findGitRepositoryRoot.mockResolvedValue(null);
        registerGitHandlers(dependencies);

        const result = await ipcHandlers.get("git:diff")!(
            createEvent(14),
            process.cwd(),
            "main.ts",
            false,
            false,
        );

        expect(result).toEqual({
            path: "main.ts",
            diff: "",
            binary: false,
        });
        expect(gitMocks.getGitDiff).not.toHaveBeenCalled();
    });

    it("refuses commits outside a Git repository before invoking Git commit", async () => {
        const dependencies = createDependencies();
        gitMocks.findGitRepositoryRoot.mockResolvedValue(null);
        registerGitHandlers(dependencies);

        const result = await ipcHandlers.get("git:commit")!(
            createEvent(15),
            process.cwd(),
            "wip",
        );

        expect(result).toEqual({
            ok: false,
            message: "Open a Git workspace before committing changes.",
        });
        expect(gitMocks.commitGitChanges).not.toHaveBeenCalled();
    });

    it("loads one commit's file list by hash for a graph node", async () => {
        const dependencies = createDependencies();
        advancedGitMocks.getGitCommitDetail.mockResolvedValue({
            hash: "abc1234",
            shortHash: "abc1234",
            subject: "feature work",
            authorName: "Axon Test",
            authorEmail: "axon@example.com",
            authorAvatarUrl: "",
            authorProfileUrl: "",
            date: "",
            relativeDate: "",
            body: "",
            files: [],
        });
        registerGitHandlers(dependencies);

        const detail = await ipcHandlers.get("git:commitDetail")!(
            createEvent(16),
            process.cwd(),
            "abc1234",
        );

        expect(advancedGitMocks.getGitCommitDetail).toHaveBeenCalledWith(
            process.cwd(),
            "abc1234",
            process.cwd(),
        );
        expect(detail).toEqual(expect.objectContaining({ hash: "abc1234" }));
    });

    it("answers commit detail with null outside a Git repository", async () => {
        const dependencies = createDependencies();
        gitMocks.findGitRepositoryRoot.mockResolvedValue(null);
        registerGitHandlers(dependencies);

        const detail = await ipcHandlers.get("git:commitDetail")!(
            createEvent(17),
            process.cwd(),
            "abc1234",
        );

        expect(detail).toBeNull();
        expect(advancedGitMocks.getGitCommitDetail).not.toHaveBeenCalled();
    });
});
