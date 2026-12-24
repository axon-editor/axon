/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AiChatStreamEvent } from "../../../../../../../shared/ai/ai";
import { type OpenCodeClient } from "../../../client/api";
import { type OpenCodeUsageState } from "../state/types";

const CONTEXT_USAGE_TIMEOUT_MS = 2_000;
const CONTEXT_REFRESH_INTERVAL_MS = 3_000;

interface RefreshContextInput {
    client: OpenCodeClient | null;
    sessionID: string;
    state: OpenCodeUsageState;
    requestId: string;
    send: (event: AiChatStreamEvent) => void;
    isDone: () => boolean;
}

// Keeps the sidebar percentage close to what the provider is actually about
// to send. The endpoint is experimental and may be missing on older servers,
// so a failure leaves the previous numbers in place instead of clearing the
// footer.
export const refreshOpenCodeContext = ({
    client,
    sessionID,
    state,
    requestId,
    send,
    isDone,
}: RefreshContextInput) => {
    if (!client || !sessionID) return;
    const now = Date.now();
    if (now - state.lastContextRead < CONTEXT_REFRESH_INTERVAL_MS) return;
    // Mark the attempt before the request starts. A timed-out fetch must still
    // hold off the next one, otherwise a slow server stacks requests on every
    // step of a long tool loop.
    state.lastContextRead = now;

    const controller = new AbortController();
    const timeout = setTimeout(
        () => controller.abort(),
        CONTEXT_USAGE_TIMEOUT_MS,
    );
    void client
        .contextUsage(sessionID, controller.signal)
        .then((context) => {
            // A run can finish while the request is in flight. Sending after that
            // would paint stale counters into a conversation the user already left.
            if (isDone()) return;
            state.usage = {
                ...state.usage,
                contextMeasured: context.window?.measured ?? 0,
                contextLimit: context.window?.limit ?? 0,
                // Only the live source comes from measured prompt parts. Labelling an
                // estimate as exact would make the percentage look more trustworthy.
                contextEstimated: context.prompt?.source === "estimated",
            };
            send({
                requestId,
                type: "usage",
                usage: { ...state.usage },
            });
        })
        .catch(() => {
            // Older managed servers have no context endpoint. Keeping the last
            // values is better than hiding the whole usage chip on every error.
        })
        .finally(() => clearTimeout(timeout));
};
