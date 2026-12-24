/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { hasOpenCodeBackgroundWork } from "../../run/background/hasBackgroundWork";
import { type OpenCodeClient } from "../../client/api";

const clientWithJobs = (
    backgroundJobs: ReturnType<typeof vi.fn>,
): OpenCodeClient => ({ backgroundJobs }) as unknown as OpenCodeClient;

describe("hasOpenCodeBackgroundWork", () => {
    it("reports pending jobs for the root session and its descendants", async () => {
        const backgroundJobs = vi
            .fn()
            .mockResolvedValue([
                { id: "job_1", kind: "subagent", status: "running" },
            ]);
        const controller = new AbortController();

        const hasWork = await hasOpenCodeBackgroundWork(
            clientWithJobs(backgroundJobs),
            "session_1",
            controller.signal,
        );

        expect(hasWork).toBe(true);
        expect(backgroundJobs).toHaveBeenCalledWith(
            "session_1",
            expect.any(AbortSignal),
        );
    });

    it("reports false when no background work remains", async () => {
        const hasWork = await hasOpenCodeBackgroundWork(
            clientWithJobs(vi.fn().mockResolvedValue([])),
            "session_1",
            new AbortController().signal,
        );

        expect(hasWork).toBe(false);
    });

    it("returns null when the experimental endpoint is unavailable", async () => {
        const hasWork = await hasOpenCodeBackgroundWork(
            clientWithJobs(vi.fn().mockRejectedValue(new Error("404"))),
            "session_1",
            new AbortController().signal,
        );

        expect(hasWork).toBeNull();
    });
});
