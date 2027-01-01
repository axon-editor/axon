/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type FileNode } from "@axon-editor/renderer/shared/lib/backend/api";

// Folder picker order matches the sidebar: directories first, then files, with
// names sorted so the same folder reads identically in both navigation paths.
export const sortFolderChildren = (children: FileNode[]) =>
    [...children].sort((left, right) => {
        if (left.is_dir !== right.is_dir) return left.is_dir ? -1 : 1;
        return left.name.localeCompare(right.name);
    });

export const filterFolderChildren = (children: FileNode[], query: string) => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return children;
    return children.filter((child) =>
        child.name.toLowerCase().includes(normalizedQuery),
    );
};
