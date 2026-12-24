/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Tree comparisons must treat "/a/b" and "/a/b/" as the same path, and
// Windows separators as "/", or folder operations and git decorations
// silently miss matches when paths come from different sources.
export function normalizeTreePath(path: string) {
    return path.replace(/\\/g, "/").replace(/\/+$/, "");
}
