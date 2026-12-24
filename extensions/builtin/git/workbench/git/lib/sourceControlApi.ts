/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type GitChange,
    type GitDiffResult,
} from "@axon-editor/shared/workspace/git";
import { isNewGitChange } from "@axon-editor/shared/git/changeState";

export type GitMutationAction = "stage" | "unstage" | "discard";

export async function runSourceControlAction(
    folderPath: string,
    change: GitChange,
    action: GitMutationAction,
) {
    return window.axon.runGitAction(folderPath, change.absolutePath, action);
}

export async function runSourceControlBatchAction(
    folderPath: string,
    changes: GitChange[],
    action: GitMutationAction,
) {
    // The UI can pass staged and unstaged groups together, but each Git mutation
    // must still be narrowed to files that can actually accept that action.
    // Keeping the filter in the Git service helper prevents future source-control
    // views from accidentally discarding or staging files outside the visible set.
    const actionableChanges = changes.filter((change) => {
        if (action === "stage") return change.unstaged;
        if (action === "unstage") return change.staged;
        return change.unstaged;
    });

    for (const change of actionableChanges) {
        await runSourceControlAction(folderPath, change, action);
    }

    return actionableChanges;
}

export async function commitSourceControlChanges(
    folderPath: string,
    message: string,
) {
    return window.axon.commitGitChanges(folderPath, message);
}

export const loadSourceControlDiff = (
    folderPath: string,
    change: GitChange,
): Promise<GitDiffResult> =>
    window.axon.getGitDiff(
        folderPath,
        change.absolutePath,
        change.staged,
        // A staged-new file edited again is still a new file with no base in HEAD,
        // so its diff should show the full addition rather than only post-stage
        // modifications that disagree with the green editor paint.
        isNewGitChange(change),
    );

export async function copyGitText(text: string) {
    return window.axon.copyText(text);
}
