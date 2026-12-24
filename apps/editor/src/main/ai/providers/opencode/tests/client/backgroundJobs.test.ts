/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { createOpenCodeClient } from "../../client/api";

describe("OpenCode background job API", () => {
    it("lists active jobs for the session and its descendants", async () => {
        const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(
                JSON.stringify({
                    data: [
                        { id: "job_1", kind: "subagent", status: "running" },
                    ],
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

        const jobs = await client.backgroundJobs("session/1");

        expect(fetchMock).toHaveBeenCalledWith(
            "http://127.0.0.1:1234/api/experimental/job?sessionID=session%2F1&descendants=true",
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization: expect.stringMatching(/^Basic /),
                }),
            }),
        );
        expect(jobs).toEqual([
            { id: "job_1", kind: "subagent", status: "running" },
        ]);
        fetchMock.mockRestore();
    });
});
