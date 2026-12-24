/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

type GitTreeTone = "added" | "modified" | "deleted" | "mixed";

// Tone a file-tree row gets from Git state. "mixed" only appears when a
// folder's descendants disagree, which mergeGitDecorations produces while
// walking changes up the tree (see buildGitDecorationMap).
export interface GitTreeDecoration {
    tone: GitTreeTone;
}
