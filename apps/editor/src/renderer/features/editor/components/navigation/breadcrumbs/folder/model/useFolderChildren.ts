/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import {
    getTree,
    type FileNode,
} from "@axon-editor/renderer/shared/lib/backend/api";
import { sortFolderChildren } from "./folderChildren";

// The breadcrumb folder browser fetches one folder at a time. Returning the
// loading and error states keeps the popover honest when a folder is removed
// or permissions change between clicks.
export const useFolderChildren = (
    folderPath: string,
    rootPath: string | null,
) => {
    const [children, setChildren] = useState<FileNode[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reloadNonce, setReloadNonce] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);

        void getTree(folderPath, rootPath ?? folderPath)
            .then((tree) => {
                if (cancelled) return;
                setChildren(sortFolderChildren(tree.children ?? []));
            })
            .catch((reason: unknown) => {
                if (cancelled) return;
                setChildren([]);
                setError(
                    reason instanceof Error
                        ? reason.message
                        : "Could not load this folder.",
                );
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [folderPath, reloadNonce, rootPath]);

    return {
        children,
        loading,
        error,
        reload: () => setReloadNonce((nonce) => nonce + 1),
    };
};
