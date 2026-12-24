/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AiUsageInfo } from "../../../../../../../shared/ai/ai";
import { type OpenCodeUsageState } from "./types";

// Object fields are absent on error payloads and older servers. Reading through
// optional guards keeps the footer at zero instead of throwing inside the
// event loop and dropping the turn.
const recordField = (value: unknown): Record<string, unknown> | undefined =>
    value && typeof value === "object"
        ? (value as Record<string, unknown>)
        : undefined;

const numberField = (
    source: Record<string, unknown> | undefined,
    key: string,
): number => {
    const value = source?.[key];
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
};

const usageFromEventData = (data: Record<string, unknown>): AiUsageInfo => {
    const tokens = recordField(data.tokens);
    const cache = recordField(tokens?.cache);
    return {
        inputTokens: numberField(tokens, "input"),
        outputTokens: numberField(tokens, "output"),
        reasoningTokens: numberField(tokens, "reasoning"),
        cacheReadTokens: numberField(cache, "read"),
        cacheWriteTokens: numberField(cache, "write"),
        costUsd: numberField(data, "cost"),
        contextMeasured: 0,
        contextLimit: 0,
        contextEstimated: false,
    };
};

// Session totals win because step events only describe the last model call.
// Summing steps is the fallback until a server that emits session totals sends
// its first update, after which steps must be ignored or the same call counts
// twice.
export const applyOpenCodeUsageEvent = (
    state: OpenCodeUsageState,
    data: Record<string, unknown>,
    sessionTotals: boolean,
) => {
    const next = usageFromEventData(data);
    if (sessionTotals) {
        // Keep any fetched context fields. They come from a separate endpoint and
        // this event only carries token and cost totals.
        state.usage = {
            ...state.usage,
            inputTokens: next.inputTokens,
            outputTokens: next.outputTokens,
            reasoningTokens: next.reasoningTokens,
            cacheReadTokens: next.cacheReadTokens,
            cacheWriteTokens: next.cacheWriteTokens,
            costUsd: next.costUsd,
        };
        state.sessionTotalsSeen = true;
        return;
    }
    if (state.sessionTotalsSeen) return;

    state.usage = {
        ...state.usage,
        inputTokens: state.usage.inputTokens + next.inputTokens,
        outputTokens: state.usage.outputTokens + next.outputTokens,
        reasoningTokens: state.usage.reasoningTokens + next.reasoningTokens,
        cacheReadTokens: state.usage.cacheReadTokens + next.cacheReadTokens,
        cacheWriteTokens: state.usage.cacheWriteTokens + next.cacheWriteTokens,
        costUsd: state.usage.costUsd + next.costUsd,
    };
};
