/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, type Dispatch, type SetStateAction } from "react";
import { getExpandedAncestorPaths } from "../../model/treePath";

interface UseRevealFolderExpansionOptions {
    activeFile: string | null;
    revealPath: string | null;
    revealNonce?: number;
    rootPath: string | null;
    setExpandedPaths: Dispatch<SetStateAction<Set<string>>>;
}

// Reveal expansion runs only when the active file or an explicit reveal request
// changes. Doing this in the sidebar instead of per tree-node mount keeps a
// collapsed subtree collapsed when "Remember expanded folders" is disabled.
export const useRevealFolderExpansion = ({
    activeFile,
    revealPath,
    revealNonce,
    rootPath,
    setExpandedPaths,
}: UseRevealFolderExpansionOptions) => {
    useEffect(() => {
        if (!rootPath) return;
        const ancestorPaths = [activeFile, revealPath]
            .filter((path): path is string => Boolean(path))
            .flatMap((path) => getExpandedAncestorPaths(path, rootPath));
        if (ancestorPaths.length === 0) return;
        setExpandedPaths((previous) => {
            if (ancestorPaths.every((path) => previous.has(path))) {
                return previous;
            }
            const next = new Set(previous);
            for (const path of ancestorPaths) next.add(path);
            return next;
        });
    }, [
        activeFile,
        revealNonce,
        revealPath,
        rootPath,
        setExpandedPaths,
    ]);
};
