/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type GitChange,
    type GitFileState,
} from "@axon-editor/shared/workspace/git";
import {
    getGitChangeSideState,
    type GitChangeSide,
} from "@axon-editor/shared/git/changeState";

const stateLabels: Record<GitFileState, string> = {
    modified: "M",
    added: "A",
    deleted: "D",
    renamed: "R",
    copied: "C",
    untracked: "U",
    ignored: "I",
    unknown: "?",
};

// Selected previews and copied context are not tied to a group row, so choose
// the side that best describes the working state when a file appears in both.
export const getChangeSide = (change: GitChange): GitChangeSide =>
    change.unstaged ? "unstaged" : "staged";

export const changeLabel = (
    change: GitChange,
    side: GitChangeSide = getChangeSide(change),
) => stateLabels[getGitChangeSideState(change, side)];

export const sameGitChange = (left: GitChange, right: GitChange) => {
    return (
        left.absolutePath === right.absolutePath &&
        left.oldPath === right.oldPath &&
        left.indexState === right.indexState &&
        left.worktreeState === right.worktreeState &&
        left.staged === right.staged &&
        left.unstaged === right.unstaged
    );
};

export const getFileName = (path: string) => {
    return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
};
