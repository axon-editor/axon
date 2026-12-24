/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import type { AgentApiHostRequest } from "../../../../shared/agent/agentApi";
import { hasAgentTool, runAgentTool } from "../../tools/registry";
import { createAgentHost } from "./agentHost";

const RENDERER_ID = 31;
const OTHER_RENDERER_ID = 32;
const EXTENSION_ID = "axon.test.agent";
const OTHER_EXTENSION_ID = "axon.other.agent";

const createRequestRecorder = () => {
    const requests: AgentApiHostRequest[] = [];
    return {
        requests,
        sendToRenderer: (_rendererId: number, request: AgentApiHostRequest) => {
            requests.push(request);
            return true;
        },
    };
};

describe("AgentHost", () => {
    it("lists agents from the injected registry", async () => {
        const host = createAgentHost({
            sendToRenderer: () => true,
            listAgents: async () => [
                {
                    id: "axon.agent.local",
                    title: "Axon Local Agent",
                    description: "Local project assistant",
                    view: "axon.agent",
                },
            ],
        });

        await expect(host.listAgents()).resolves.toEqual([
            {
                id: "axon.agent.local",
                title: "Axon Local Agent",
                description: "Local project assistant",
                view: "axon.agent",
            },
        ]);
    });

    it("records conversation and run ownership for open and sendMessage", async () => {
        const recorder = createRequestRecorder();
        const host = createAgentHost({
            sendToRenderer: recorder.sendToRenderer,
            listAgents: async () => [],
        });

        const openPromise = host.open(EXTENSION_ID, RENDERER_ID, {
            prompt: "Explain this file",
        });
        const openRequest = recorder.requests[0];
        if (!openRequest) throw new Error("Expected an open request.");
        host.handleResult(RENDERER_ID, {
            requestId: openRequest.requestId,
            result: {
                ok: true,
                message: "Opened.",
                conversationId: "conversation-1",
                runId: "run-1",
            },
        });
        await expect(openPromise).resolves.toEqual({
            ok: true,
            message: "Opened.",
            agent: undefined,
            conversationId: "conversation-1",
            runId: "run-1",
        });

        const sendPromise = host.sendMessage(EXTENSION_ID, RENDERER_ID, {
            prompt: "Follow up",
        });
        const sendRequest = recorder.requests[1];
        if (!sendRequest) throw new Error("Expected a send request.");
        host.handleResult(RENDERER_ID, {
            requestId: sendRequest.requestId,
            result: {
                ok: true,
                message: "Started.",
                conversationId: "conversation-2",
                runId: "run-2",
            },
        });
        await expect(sendPromise).resolves.toEqual({
            ok: true,
            message: "Started.",
            conversationId: "conversation-2",
            runId: "run-2",
        });

        const listPromise = host.listConversations(EXTENSION_ID, RENDERER_ID);
        const listRequest = recorder.requests[2];
        if (!listRequest) throw new Error("Expected a list request.");
        host.handleResult(RENDERER_ID, {
            requestId: listRequest.requestId,
            result: {
                ok: true,
                message: "Listed.",
                conversations: [
                    {
                        id: "conversation-1",
                        title: "First",
                        createdAt: 1,
                        updatedAt: 2,
                        pinned: false,
                        active: false,
                        messageCount: 2,
                    },
                    {
                        id: "conversation-2",
                        title: "Second",
                        createdAt: 3,
                        updatedAt: 4,
                        pinned: false,
                        active: true,
                        messageCount: 1,
                    },
                    {
                        id: "conversation-user",
                        title: "User conversation",
                        createdAt: 5,
                        updatedAt: 6,
                        pinned: false,
                        active: false,
                        messageCount: 9,
                    },
                ],
            },
        });
        await expect(listPromise).resolves.toEqual([
            expect.objectContaining({ id: "conversation-1" }),
            expect.objectContaining({ id: "conversation-2" }),
        ]);
    });

    it("rejects invalid requests and unknown agent runs", async () => {
        const sendToRenderer = vi.fn(() => true);
        const host = createAgentHost({
            sendToRenderer,
            listAgents: async () => [],
        });

        await expect(
            host.sendMessage(EXTENSION_ID, RENDERER_ID, { prompt: "   " }),
        ).resolves.toEqual({
            ok: false,
            message: "Agent prompt must be a non-empty string.",
        });
        await expect(
            host.cancel(EXTENSION_ID, RENDERER_ID, { runId: "missing-run" }),
        ).resolves.toEqual({
            ok: false,
            message: "No agent run matches missing-run.",
        });
        await expect(
            host.cancel(EXTENSION_ID, RENDERER_ID, {}),
        ).resolves.toEqual({
            ok: false,
            message: "No active agent run to cancel.",
        });
        expect(sendToRenderer).not.toHaveBeenCalled();
    });

    it("cancels only the calling extension's run and routes to its owner renderer", async () => {
        const recorder = createRequestRecorder();
        const host = createAgentHost({
            sendToRenderer: recorder.sendToRenderer,
            listAgents: async () => [],
        });

        const sendPromise = host.sendMessage(EXTENSION_ID, RENDERER_ID, {
            prompt: "Run a task",
        });
        const sendRequest = recorder.requests[0];
        if (!sendRequest) throw new Error("Expected a send request.");
        host.handleResult(RENDERER_ID, {
            requestId: sendRequest.requestId,
            result: {
                ok: true,
                message: "Started.",
                conversationId: "conversation-1",
                runId: "run-1",
            },
        });
        await sendPromise;

        await expect(
            host.cancel(OTHER_EXTENSION_ID, OTHER_RENDERER_ID, {
                runId: "run-1",
            }),
        ).resolves.toEqual({
            ok: false,
            message: "No agent run matches run-1.",
        });

        const cancelPromise = host.cancel(EXTENSION_ID, OTHER_RENDERER_ID, {
            runId: "run-1",
        });
        const cancelRequest = recorder.requests[1];
        if (!cancelRequest) throw new Error("Expected a cancel request.");
        expect(cancelRequest.operation).toBe("cancel");
        host.handleResult(RENDERER_ID, {
            requestId: cancelRequest.requestId,
            result: { ok: true, message: "Cancelled." },
        });
        await expect(cancelPromise).resolves.toEqual({
            ok: true,
            message: "Cancelled.",
        });
    });

    it("registers tools, runs handlers, and releases them with the extension", async () => {
        const host = createAgentHost({
            sendToRenderer: () => true,
            listAgents: async () => [],
        });
        const handler = vi.fn(async () => ({
            ok: true,
            result: "tool output",
        }));
        host.registerTool(
            EXTENSION_ID,
            {
                name: "example_tool",
                title: "Example tool",
                description: "Runs an example action.",
                parameters: {
                    query: { type: "string", description: "Search query" },
                },
                required: ["query"],
            },
            handler,
        );
        expect(hasAgentTool("example_tool")).toBe(true);
        await expect(
            runAgentTool("example_tool", "call-1", { query: "axon" }),
        ).resolves.toEqual({
            ok: true,
            message: undefined,
            result: "tool output",
        });
        expect(handler).toHaveBeenCalledWith({
            callId: "call-1",
            toolName: "example_tool",
            arguments: { query: "axon" },
        });
        expect(() =>
            host.registerTool(
                EXTENSION_ID,
                {
                    name: "planning_create",
                    title: "Reserved",
                    description: "Collides with a host tool.",
                },
                handler,
            ),
        ).toThrow('Agent tool name "planning_create" is reserved by Axon.');

        host.releaseExtension(EXTENSION_ID);
        expect(hasAgentTool("example_tool")).toBe(false);
    });

    it("dispatches events only for runs owned by the calling extension", async () => {
        const recorder = createRequestRecorder();
        const host = createAgentHost({
            sendToRenderer: recorder.sendToRenderer,
            listAgents: async () => [],
        });
        const listener = vi.fn();
        const otherListener = vi.fn();
        host.onEvent(EXTENSION_ID, listener);
        host.onEvent(OTHER_EXTENSION_ID, otherListener);

        const sendPromise = host.sendMessage(EXTENSION_ID, RENDERER_ID, {
            prompt: "Stream",
        });
        const sendRequest = recorder.requests[0];
        if (!sendRequest) throw new Error("Expected a send request.");
        host.handleResult(RENDERER_ID, {
            requestId: sendRequest.requestId,
            result: {
                ok: true,
                message: "Started.",
                conversationId: "conversation-1",
                runId: "run-1",
            },
        });
        await sendPromise;

        host.handleEvent(RENDERER_ID, {
            extensionId: EXTENSION_ID,
            event: {
                type: "delta",
                runId: "run-1",
                conversationId: "conversation-1",
                delta: "hello",
            },
        });
        host.handleEvent(RENDERER_ID, {
            extensionId: OTHER_EXTENSION_ID,
            event: { type: "delta", runId: "run-1", delta: "wrong extension" },
        });
        host.handleEvent(OTHER_RENDERER_ID, {
            extensionId: EXTENSION_ID,
            event: { type: "delta", runId: "run-1", delta: "wrong renderer" },
        });
        expect(listener).toHaveBeenCalledExactlyOnceWith({
            type: "delta",
            runId: "run-1",
            conversationId: "conversation-1",
            delta: "hello",
        });
        expect(otherListener).not.toHaveBeenCalled();

        host.handleEvent(RENDERER_ID, {
            extensionId: EXTENSION_ID,
            event: { type: "run-finished", runId: "run-1" },
        });
        host.handleEvent(RENDERER_ID, {
            extensionId: EXTENSION_ID,
            event: { type: "delta", runId: "run-1", delta: "late" },
        });
        expect(listener).toHaveBeenCalledTimes(2);
    });
});
