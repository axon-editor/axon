/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type AiUsageInfo } from "@axon-editor/shared/ai/ai";

const TOKENS_PER_THOUSAND = 1_000;
const TOKENS_PER_MILLION = 1_000_000;
const PERCENT_SCALE = 100;
const SUB_CENT_COST_THRESHOLD = 0.01;

// Keeps the footer stable as counts grow: three significant shapes instead of
// a number that changes width on every step.
const formatTokens = (count: number): string => {
    if (count >= TOKENS_PER_MILLION) {
        return `${trimTrailingZero(count / TOKENS_PER_MILLION)}M`;
    }
    if (count >= TOKENS_PER_THOUSAND) {
        return `${trimTrailingZero(count / TOKENS_PER_THOUSAND)}k`;
    }
    return String(Math.trunc(count));
};

const trimTrailingZero = (value: number): string =>
    value.toFixed(1).replace(/\.0$/, "");

// Keeps sub-cent costs visible. Rounding everything to cents made a cheap turn
// look free even though the provider charged for it.
const formatCost = (cost: number): string =>
    cost < SUB_CENT_COST_THRESHOLD
        ? `$${cost.toFixed(4)}`
        : `$${cost.toFixed(2)}`;

// Condenses the provider's counters into the one line the sidebar footer has
// room for. Input and output stay separate so cache and reasoning fields do
// not crowd out the numbers most turns are judged by.
export const formatAgentUsage = (usage: AiUsageInfo): string => {
    const parts: string[] = [];

    if (usage.inputTokens > 0 || usage.outputTokens > 0) {
        parts.push(
            `${formatTokens(usage.inputTokens)}↑ ${formatTokens(usage.outputTokens)}↓`,
        );
    }

    if (usage.contextLimit > 0 && usage.contextMeasured > 0) {
        const percent = Math.floor(
            (usage.contextMeasured * PERCENT_SCALE) / usage.contextLimit,
        );
        // The tilde marks values OpenCode estimated from text instead of
        // measuring from prompt parts, so users know how far to trust it.
        parts.push(
            usage.contextEstimated ? `ctx ~${percent}%` : `ctx ${percent}%`,
        );
    }

    if (usage.costUsd > 0) {
        parts.push(formatCost(usage.costUsd));
    }

    return parts.join(" · ");
};
