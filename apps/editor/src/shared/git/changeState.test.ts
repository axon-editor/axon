/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import {
    getGitChangeDecorationState,
    getGitChangeSideState,
    isNewGitChange,
} from "./changeState";
import { type GitChange, type GitFileState } from "../workspace/git";

const createChange = (
    indexState: GitFileState,
    worktreeState: GitFileState,
    overrides: Partial<GitChange> = {},
): GitChange => ({
    path: "/workspace/src/new-file.ts",
    absolutePath: "/workspace/src/new-file.ts",
    oldPath: null,
    indexState,
    worktreeState,
    staged:
        indexState !== "unknown" &&
        indexState !== "ignored" &&
        indexState !== "untracked",
    unstaged:
        worktreeState !== "unknown" &&
        worktreeState !== "ignored" &&
        worktreeState !== "untracked"
            ? true
            : indexState === "untracked",
    ...overrides,
});

describe("Git change state helpers", () => {
    it("keeps an untracked new file new in every surface", () => {
        const change = createChange("untracked", "untracked", {
            staged: false,
            unstaged: true,
        });

        expect(isNewGitChange(change)).toBe(true);
        expect(getGitChangeDecorationState(change)).toBe("untracked");
        expect(getGitChangeSideState(change, "unstaged")).toBe("untracked");
    });

    it("shows added and modified badges per Source Control side for AM files", () => {
        const change = createChange("added", "modified", {
            staged: true,
            unstaged: true,
        });

        // A staged new file edited again belongs to both groups, but each group
        // needs its own badge instead of showing "A" twice.
        expect(getGitChangeSideState(change, "staged")).toBe("added");
        expect(getGitChangeSideState(change, "unstaged")).toBe("modified");
    });

    it("keeps the tree decoration green for a staged new file edited in the worktree", () => {
        const change = createChange("added", "modified", {
            staged: true,
            unstaged: true,
        });

        expect(getGitChangeDecorationState(change)).toBe("added");
    });

    it("reports deleted when a staged new file was removed from the worktree", () => {
        const change = createChange("added", "deleted", {
            staged: true,
            unstaged: true,
        });

        expect(getGitChangeDecorationState(change)).toBe("deleted");
    });

    it("uses worktree state for an ordinary modified file", () => {
        const change = createChange("unknown", "modified", {
            staged: false,
            unstaged: true,
        });

        expect(getGitChangeDecorationState(change)).toBe("modified");
        expect(getGitChangeSideState(change, "unstaged")).toBe("modified");
    });
});
