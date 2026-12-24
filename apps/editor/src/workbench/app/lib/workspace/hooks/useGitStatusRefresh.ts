/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import { type GitStatusResult } from "../../../../../shared/workspace/git";
import { mergeGitStatusResult } from "../git/gitStatusMerge";
import { type OutputEntryLevel } from "../../../../../platform/panel/bottomPanel";
import { createLatestTaskQueue } from "../../async/latestTaskQueue";

interface GitStatusRefreshOptions {
    appendOutput: (
        source: string,
        message: string,
        level?: OutputEntryLevel,
    ) => void;
    folderPath: string | null;
    setGitStatus: Dispatch<SetStateAction<GitStatusResult | null>>;
}

export function useGitStatusRefresh({
    appendOutput,
    folderPath,
    setGitStatus,
}: GitStatusRefreshOptions) {
    const requestIdRef = useRef(0);
    const activeFolderPathRef = useRef<string | null>(folderPath);
    const lastSlowRefreshOutputRef = useRef(0);
    const executeRefreshRef = useRef<
        (options?: { silent?: boolean }) => Promise<void>
    >(async () => undefined);
    const refreshQueueRef = useRef(
        createLatestTaskQueue((options?: { silent?: boolean }) =>
            executeRefreshRef.current(options),
        ),
    );
    activeFolderPathRef.current = folderPath;

    executeRefreshRef.current = useCallback(
        async (options?: { silent?: boolean }) => {
            if (!folderPath) {
                requestIdRef.current += 1;
                setGitStatus(null);
                return;
            }

            const requestedFolderPath = folderPath;
            const requestId = requestIdRef.current + 1;
            requestIdRef.current = requestId;

            try {
                const refreshStartedAt = performance.now();
                const nextStatus =
                    await window.axon.getGitStatus(requestedFolderPath);
                const refreshDurationMs = Math.round(
                    performance.now() - refreshStartedAt,
                );

                // Native file events, Git metadata events, saves, focus changes, and
                // the fallback heartbeat can request status close together. Only the
                // newest request for the still-active folder may update React state;
                // otherwise a slow old snapshot can overwrite a newer Git result.
                if (
                    requestId !== requestIdRef.current ||
                    activeFolderPathRef.current !== requestedFolderPath
                ) {
                    return;
                }

                setGitStatus((current) =>
                    mergeGitStatusResult(current, nextStatus),
                );
                if (
                    refreshDurationMs > 1200 &&
                    Date.now() - lastSlowRefreshOutputRef.current > 10_000
                ) {
                    lastSlowRefreshOutputRef.current = Date.now();
                    appendOutput(
                        "git",
                        `Git status refresh took ${refreshDurationMs}ms. Watcher updates may be catching up.`,
                        "warning",
                    );
                }
                if (!options?.silent) {
                    appendOutput(
                        "git",
                        nextStatus.degraded
                            ? "Git status scan failed. Showing the last known changes."
                            : nextStatus.isRepository
                              ? `Git status found ${nextStatus.changes.length} changed file${nextStatus.changes.length === 1 ? "" : "s"}.`
                              : "Workspace is not a Git repository.",
                        nextStatus.degraded
                            ? "warning"
                            : nextStatus.isRepository
                              ? "success"
                              : "warning",
                    );
                }
            } catch (err) {
                if (
                    requestId !== requestIdRef.current ||
                    activeFolderPathRef.current !== requestedFolderPath
                ) {
                    return;
                }
                // A failed refresh must not erase a repository that was already
                // painted. Two windows can poll Git close together, and treating one
                // timeout or index-lock race as "not a repository" removes every Git
                // button and line decoration until the next successful heartbeat.
                console.error("failed to refresh git status:", err);
                appendOutput(
                    "git",
                    `Failed to refresh Git status: ${
                        err instanceof Error ? err.message : String(err)
                    }`,
                    "error",
                );
            }
        },
        [appendOutput, folderPath, setGitStatus],
    );

    return useCallback(
        (options?: { silent?: boolean }) =>
            refreshQueueRef.current.run(options),
        [],
    );
}
