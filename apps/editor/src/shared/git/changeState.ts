/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Shared Git change classification for every Axon surface that paints or labels
// changes. Whether a file is new, modified, or newly created after staging must
// read the same in Source Control, the sidebar tree, and editor line paint.
import { type GitChange, type GitFileState } from "../workspace/git";

export type GitChangeSide = "staged" | "unstaged";

const isUsableGitState = (state: GitFileState) =>
    state !== "unknown" && state !== "ignored";

// A new file keeps new-file semantics for as long as it exists in either side
// of the index. Git reports an edited staged new file as `AM`, and treating
// that as an ordinary modification made the sidebar folder turn gold while the
// Source Control badge and editor paint still showed green.
export const isNewGitChange = (change: GitChange) =>
    change.indexState === "added" ||
    change.indexState === "untracked" ||
    change.worktreeState === "added" ||
    change.worktreeState === "untracked";

// Source Control has separate staged and changes groups, and each group should
// describe the side it belongs to. Using indexState for both made an `AM` file
// show the same added badge in both groups and hid the fact that the working
// copy had newer edits waiting to be staged.
export const getGitChangeSideState = (
    change: GitChange,
    side: GitChangeSide,
): GitFileState => {
    if (side === "staged") {
        if (isUsableGitState(change.indexState)) return change.indexState;
        if (isUsableGitState(change.worktreeState)) return change.worktreeState;
    } else {
        if (isUsableGitState(change.worktreeState)) return change.worktreeState;
        if (isUsableGitState(change.indexState)) return change.indexState;
    }
    // Unknown and ignored statuses have no badge of their own. Modified is the
    // safest fallback because the path came from Git status and therefore changed.
    return "modified";
};

// Sidebar and workspace-tree rows need one tone per file rather than a side-
// specific badge. New files win over worktree edits so saving a new file never
// flips its folder from green to gold before the file is committed.
export const getGitChangeDecorationState = (
    change: GitChange,
): GitFileState => {
    if (isNewGitChange(change)) {
        // `AD` means a staged addition was deleted from the working tree. Deleted
        // feedback is more useful there than painting a missing file as green.
        if (
            change.indexState === "added" &&
            change.worktreeState === "deleted"
        ) {
            return "deleted";
        }
        return change.indexState === "untracked" ||
            change.worktreeState === "untracked"
            ? "untracked"
            : "added";
    }

    return getGitChangeSideState(change, "unstaged");
};
