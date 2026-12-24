/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { type OpenCodeClient } from "../../client/api";
import { refreshOpenCodeContext } from "../../run/usage/context/refreshContext";
import { applyOpenCodeUsageEvent } from "../../run/usage/state/applyUsageEvent";
import { createOpenCodeUsageState } from "../../run/usage/state/createUsageState";

const clientWithContextUsage = (
    contextUsage: ReturnType<typeof vi.fn>,
): OpenCodeClient => ({ contextUsage }) as unknown as OpenCodeClient;

describe("OpenCode usage state", () => {
    it("keeps context values when session totals replace token counters", () => {
        const state = createOpenCodeUsageState();
        state.usage = {
            ...state.usage,
            contextMeasured: 34_000,
            contextLimit: 100_000,
            contextEstimated: false,
        };

        applyOpenCodeUsageEvent(
            state,
            { cost: 0.02, tokens: { input: 500, output: 80 } },
            true,
        );

        expect(state.usage).toMatchObject({
            inputTokens: 500,
            outputTokens: 80,
            costUsd: 0.02,
            contextMeasured: 34_000,
            contextLimit: 100_000,
        });
    });

    it("sums step usage only until session totals arrive", () => {
        const state = createOpenCodeUsageState();
        const step = { cost: 0.001, tokens: { input: 100, output: 20 } };

        applyOpenCodeUsageEvent(state, step, false);
        applyOpenCodeUsageEvent(state, step, false);
        expect(state.usage.inputTokens).toBe(200);
        expect(state.usage.outputTokens).toBe(40);

        applyOpenCodeUsageEvent(
            state,
            { cost: 0.5, tokens: { input: 900, output: 90 } },
            true,
        );
        applyOpenCodeUsageEvent(state, step, false);
        expect(state.usage.inputTokens).toBe(900);
        expect(state.usage.outputTokens).toBe(90);
        expect(state.usage.costUsd).toBe(0.5);
    });
});

describe("OpenCode context refresh", () => {
    it("publishes measured context values and throttles rapid reads", async () => {
        const state = createOpenCodeUsageState();
        const send = vi.fn();
        const contextUsage = vi.fn().mockResolvedValue({
            window: { measured: 34_000, limit: 100_000 },
            prompt: { source: "estimated" },
        });
        const input = {
            client: clientWithContextUsage(contextUsage),
            sessionID: "session_1",
            state,
            requestId: "request_1",
            send,
            isDone: () => false,
        };

        refreshOpenCodeContext(input);
        refreshOpenCodeContext(input);

        await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
        expect(contextUsage).toHaveBeenCalledTimes(1);
        expect(state.usage).toMatchObject({
            contextMeasured: 34_000,
            contextLimit: 100_000,
            contextEstimated: true,
        });
        expect(send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "usage",
            usage: expect.objectContaining({
                contextMeasured: 34_000,
                contextEstimated: true,
            }),
        });
    });

    it("keeps the previous percentage when the endpoint fails", async () => {
        const state = createOpenCodeUsageState();
        state.usage = {
            ...state.usage,
            contextMeasured: 20_000,
            contextLimit: 100_000,
        };
        const send = vi.fn();

        refreshOpenCodeContext({
            client: clientWithContextUsage(
                vi.fn().mockRejectedValue(new Error("404")),
            ),
            sessionID: "session_1",
            state,
            requestId: "request_1",
            send,
            isDone: () => false,
        });

        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(send).not.toHaveBeenCalled();
        expect(state.usage.contextMeasured).toBe(20_000);
        expect(state.usage.contextLimit).toBe(100_000);
    });
});
