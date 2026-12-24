/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { type AiUsageInfo } from "@axon-editor/shared/ai/ai";
import { formatAgentUsage } from "./formatAgentUsage";

const emptyUsage: AiUsageInfo = {
    inputTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costUsd: 0,
    contextMeasured: 0,
    contextLimit: 0,
    contextEstimated: false,
};

describe("formatAgentUsage", () => {
    it("formats token counts, measured context, and cost", () => {
        expect(
            formatAgentUsage({
                ...emptyUsage,
                inputTokens: 12_400,
                outputTokens: 300,
                costUsd: 0.0042,
                contextMeasured: 34_000,
                contextLimit: 100_000,
            }),
        ).toBe("12.4k↑ 300↓ · ctx 34% · $0.0042");
    });

    it("marks estimated context and drops empty sections", () => {
        expect(
            formatAgentUsage({
                ...emptyUsage,
                contextMeasured: 50_000,
                contextLimit: 100_000,
                contextEstimated: true,
            }),
        ).toBe("ctx ~50%");
    });

    it("switches to millions and cents for larger totals", () => {
        expect(
            formatAgentUsage({
                ...emptyUsage,
                inputTokens: 1_200_000,
                outputTokens: 85_000,
                costUsd: 0.12,
            }),
        ).toBe("1.2M↑ 85k↓ · $0.12");
    });
});
