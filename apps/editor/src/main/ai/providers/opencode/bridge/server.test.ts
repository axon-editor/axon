/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import {
    clearOpenCodeMcpContext,
    ensureOpenCodeMcpBridge,
    setOpenCodeMcpContext,
} from "./server";

const TIMESTAMP = "2026-12-21T00:00:00.000Z";

async function rpc(
    url: string,
    token: string,
    message: Record<string, unknown>,
) {
    const response = await fetch(url, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "content-type": "application/json",
        },
        body: JSON.stringify(message),
    });
    const text = await response.text();
    return {
        status: response.status,
        body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
    };
}

describe("OpenCode MCP bridge", () => {
    it("exposes Axon tools and executes them through the active context", async () => {
        const bridge = await ensureOpenCodeMcpBridge();

        const initialized = await rpc(bridge.url, bridge.token, {
            jsonrpc: "2.0",
            id: 0,
            method: "initialize",
            params: { protocolVersion: "2025-11-25" },
        });
        expect(initialized.status).toBe(200);
        expect(initialized.body?.result).toMatchObject({
            protocolVersion: "2025-11-25",
            capabilities: { tools: {} },
        });

        const listed = await rpc(bridge.url, bridge.token, {
            jsonrpc: "2.0",
            id: 1,
            method: "tools/list",
        });
        const tools = (
            listed.body?.result as {
                tools: Array<{ name: string }>;
            }
        ).tools;
        expect(tools.map((tool) => tool.name)).toEqual(
            expect.arrayContaining([
                "planning_list",
                "planning_board_create",
                "open_file",
                "list_problems",
            ]),
        );

        const document = {
            id: "doc-1",
            kind: "note" as const,
            title: "Roadmap",
            content: "Ship it",
            pinned: false,
            boardX: null,
            boardY: null,
            createdAt: TIMESTAMP,
            updatedAt: TIMESTAMP,
        };
        const send = vi.fn();
        setOpenCodeMcpContext({
            requestId: "request-1",
            signal: new AbortController().signal,
            send,
            core: { axonCorePort: "1", axonCoreToken: "token" },
            folderPath: "/workspace",
            diagnostics: [],
            planning: {
                list: () => [document],
                save: vi.fn(),
                delete: vi.fn(),
                listBoardItems: () => [],
                saveBoardItem: vi.fn(),
                deleteBoardItem: vi.fn(),
                confirmWrites: true,
            },
        });

        const called = await rpc(bridge.url, bridge.token, {
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: { name: "planning_list", arguments: {} },
        });
        const result = called.body?.result as {
            content: Array<{ type: string; text: string }>;
            isError?: boolean;
        };
        expect(result.isError).toBeUndefined();
        expect(JSON.parse(result.content[0].text)).toEqual([document]);
        expect(send).toHaveBeenCalledWith(
            expect.objectContaining({
                requestId: "request-1",
                type: "tool-started",
            }),
        );
        clearOpenCodeMcpContext("request-1");
    });

    it("rejects unauthenticated requests", async () => {
        const bridge = await ensureOpenCodeMcpBridge();
        const response = await fetch(bridge.url, { method: "POST" });
        expect(response.status).toBe(404);
    });
});
