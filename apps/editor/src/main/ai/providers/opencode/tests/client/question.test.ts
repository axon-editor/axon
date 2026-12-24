/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { createOpenCodeClient } from "../../client/api";

describe("OpenCode question API", () => {
    it("uses the server question reply and reject endpoints", async () => {
        const fetchMock = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValue(new Response(null, { status: 204 }));
        const client = createOpenCodeClient({
            baseUrl: "http://127.0.0.1:1234",
            folderPath: "/workspace",
            logs: [],
            password: "secret",
            process: {} as never,
        });

        await client.replyQuestion("question_1", [["Node"]]);
        await client.rejectQuestion("question_2");

        expect(fetchMock).toHaveBeenNthCalledWith(
            1,
            "http://127.0.0.1:1234/api/question/question_1/reply",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({ answers: [["Node"]] }),
            }),
        );
        expect(fetchMock).toHaveBeenNthCalledWith(
            2,
            "http://127.0.0.1:1234/api/question/question_2/reject",
            expect.objectContaining({
                method: "POST",
                body: JSON.stringify({}),
            }),
        );
        fetchMock.mockRestore();
    });
});
