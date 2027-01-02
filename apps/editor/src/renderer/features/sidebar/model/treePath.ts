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

// Expanding a target for reveal must add only its parent folders. Including the
// target itself would open a revealed folder even when the caller only wanted
// its contents scrolled into view.
export const getExpandedAncestorPaths = (
    targetPath: string,
    rootPath: string,
): string[] => {
    const root = normalizeTreePath(rootPath);
    const target = normalizeTreePath(targetPath);
    if (!root || !target || target === root || !target.startsWith(`${root}/`)) {
        return [];
    }

    const parts = target.slice(root.length + 1).split("/").filter(Boolean);
    const ancestors: string[] = [];
    let current = root;
    for (let index = 0; index < parts.length - 1; index += 1) {
        current = `${current}/${parts[index]}`;
        ancestors.push(current);
    }
    return ancestors;
};
