/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import type { AiWorkspaceContext } from "../../../../../shared/ai/ai";
import type { GitStatusResult } from "../../../../../shared/workspace/git";
import type { WorkspaceIndexSummary } from "../../../../../shared/workspace/workspaceIndex";

interface WorkspaceContextOptions {
    diagnosticsCount: number;
    folderPath: string | null;
    gitStatus: GitStatusResult | null;
    openFilePaths: string[];
}

export function useWorkspaceContext({
    diagnosticsCount,
    folderPath,
    gitStatus,
    openFilePaths,
}: WorkspaceContextOptions) {
    const [workspaceIndex, setWorkspaceIndex] =
        useState<WorkspaceIndexSummary | null>(null);

    useEffect(() => {
        if (!folderPath) {
            setWorkspaceIndex(null);
            return;
        }

        let active = true;
        let refreshId = 0;
        let refreshTimer: number | null = null;
        const refresh = () => {
            if (refreshTimer !== null) window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => {
                const requestId = ++refreshId;
                void window.axon
                    .getWorkspaceIndex(folderPath)
                    .then((summary) => {
                        // File watchers can report several changes while a scan is running.
                        // The latest request must win or the shared snapshot can move
                        // backwards and briefly mislead both the status bar and the agent.
                        if (active && requestId === refreshId)
                            setWorkspaceIndex(summary);
                    });
            }, 100);
        };

        refresh();
        const dispose = window.axon.onFolderChanged(refresh);
        return () => {
            active = false;
            if (refreshTimer !== null) window.clearTimeout(refreshTimer);
            dispose();
        };
    }, [folderPath]);

    const context: AiWorkspaceContext | null =
        folderPath && workspaceIndex
            ? {
                  root: folderPath,
                  indexedFileCount: workspaceIndex.indexedFileCount,
                  folderCount: workspaceIndex.folderCount,
                  indexTruncated: workspaceIndex.truncated,
                  isGitRepository: gitStatus?.isRepository ?? false,
                  gitBranch: gitStatus?.branch ?? null,
                  gitChangeCount: gitStatus?.changes.length ?? 0,
                  diagnosticsCount,
                  openFilePaths,
              }
            : null;

    return { context, workspaceIndex };
}
