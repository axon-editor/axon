/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type GitChange,
    type GitFileState,
} from "../../../../shared/workspace/git";
import { getGitChangeDecorationState } from "../../../../shared/git/changeState";
import { type GitTreeDecoration } from "./gitTreeDecoration";
import { normalizeTreePath } from "./treePath";

// The shared helper decides whether a file is still new before the tree maps
// it to a visual tone. Keeping state priority here duplicated Source Control's
// rules and made staged-new files paint their folder as modified.
const getGitToneFromState = (
    state: GitFileState,
): GitTreeDecoration["tone"] | null => {
    if (state === "added" || state === "untracked") return "added";
    if (state === "deleted") return "deleted";
    if (state === "modified" || state === "renamed" || state === "copied") {
        return "modified";
    }
    return null;
};

const getGitDecorationForChange = (change: GitChange): GitTreeDecoration => {
    const tone =
        getGitToneFromState(getGitChangeDecorationState(change)) ?? "modified";

    return { tone };
};

// First tone wins within one path; any disagreement means the folder holds a
// mix of changes, which is what the "mixed" tone exists to show.
function mergeGitDecorations(
    current: GitTreeDecoration | undefined,
    next: GitTreeDecoration,
): GitTreeDecoration {
    if (!current) return next;
    if (current.tone === next.tone) return current;
    return { tone: "mixed" };
}

// Walks each change up its ancestor folders so a modified file tints every
// parent row, not just the file itself. Extracted from the sidebar root
// because the sidebar exceeded the line limit and this block is one concept.
export function buildGitDecorationMap(gitChanges: GitChange[] = []) {
    const decorations = new Map<string, GitTreeDecoration>();

    for (const change of gitChanges) {
        const decoration = getGitDecorationForChange(change);
        let currentPath = normalizeTreePath(change.absolutePath);

        while (currentPath) {
            decorations.set(
                currentPath,
                mergeGitDecorations(decorations.get(currentPath), decoration),
            );

            const nextPath = currentPath.split("/").slice(0, -1).join("/");
            if (nextPath === currentPath) break;
            currentPath = nextPath;
        }
    }

    return decorations;
}
