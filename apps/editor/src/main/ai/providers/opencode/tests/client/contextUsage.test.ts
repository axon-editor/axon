/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { createOpenCodeClient } from "../../client/api";

describe("OpenCode context usage API", () => {
    it("reads the experimental context endpoint for an encoded session id", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(
                JSON.stringify({
                    data: {
                        window: { measured: 34_000, limit: 100_000 },
                        prompt: { source: "estimated" },
                    },
                }),
                { status: 200 },
            ),
        );
        const client = createOpenCodeClient({
            baseUrl: "http://127.0.0.1:1234",
            folderPath: "/workspace",
            logs: [],
            password: "secret",
            process: {} as never,
        });

        const usage = await client.contextUsage("session/1");

        expect(fetchMock).toHaveBeenCalledWith(
            "http://127.0.0.1:1234/api/experimental/session/session%2F1/context/usage",
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: expect.stringMatching(/^Basic /),
                }),
            }),
        );
        expect(usage.window).toEqual({ measured: 34_000, limit: 100_000 });
        expect(usage.prompt).toEqual({ source: "estimated" });
        fetchMock.mockRestore();
    });
});
