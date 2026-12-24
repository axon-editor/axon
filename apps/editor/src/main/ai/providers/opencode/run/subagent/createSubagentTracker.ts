/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type SubagentSessionTracker } from "./types";

// OpenCode reports child sessions with a parentID instead of tagging later
// events as subagent work. Walking that chain lets a permission or question
// request from a nested subagent reach this run without exposing events from
// other conversations sharing the same server.
export const createSubagentTracker = (
    rootSessionID: string,
): SubagentSessionTracker => {
    const parentBySession = new Map<string, string>();

    const register = (sessionID: string, parentID: string) => {
        if (sessionID && parentID && sessionID !== parentID) {
            parentBySession.set(sessionID, parentID);
        }
    };

    const isDescendant = (sessionID: string) => {
        if (!sessionID || sessionID === rootSessionID) return false;
        const visited = new Set<string>();
        let current = parentBySession.get(sessionID);
        // A malformed provider payload could form a cycle. Tracking visited ids
        // keeps a waiting permission request from turning into an infinite loop.
        while (current && !visited.has(current)) {
            if (current === rootSessionID) return true;
            visited.add(current);
            current = parentBySession.get(current);
        }
        return false;
    };

    return { register, isDescendant };
};
