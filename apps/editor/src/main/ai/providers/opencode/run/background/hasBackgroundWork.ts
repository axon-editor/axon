/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type OpenCodeClient } from "../../client/api";

const BACKGROUND_JOB_TIMEOUT_MS = 2_000;

// OpenCode runs subagents and background commands in separate sessions and
// wakes the parent with a synthetic message when they finish. Querying the
// job list before ending a turn keeps the event stream subscribed so the
// sidebar can receive that wake-up instead of showing a finished answer
// without the child's follow-up.
export const hasOpenCodeBackgroundWork = async (
    client: OpenCodeClient,
    sessionID: string,
    runSignal: AbortSignal,
): Promise<boolean | null> => {
    const controller = new AbortController();
    const timeout = setTimeout(
        () => controller.abort(),
        BACKGROUND_JOB_TIMEOUT_MS,
    );
    const abortFromRun = () => controller.abort();
    if (runSignal.aborted) controller.abort();
    else runSignal.addEventListener("abort", abortFromRun, { once: true });

    try {
        const jobs = await client.backgroundJobs(sessionID, controller.signal);
        return jobs.length > 0;
    } catch {
        // Older servers do not expose the experimental job endpoint. Returning
        // null tells the caller to finish the turn the way it did before instead
        // of waiting for a wake-up that may never arrive.
        return null;
    } finally {
        clearTimeout(timeout);
        runSignal.removeEventListener("abort", abortFromRun);
    }
};
