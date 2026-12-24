/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { buildOpenCodeFormAnswer } from "../../run/session";
import { handleOpenCodeEvent } from "../../run/events";
import { createSubagentTracker } from "../../run/subagent/createSubagentTracker";
import { createOpenCodeUsageState } from "../../run/usage/state/createUsageState";

const eventContext = () => ({
    requestId: "request_1",
    sessionID: "session_1",
    send: vi.fn(),
    toolInputs: new Map<string, Record<string, unknown>>(),
    toolNames: new Map<string, string>(),
    subagentSessions: createSubagentTracker("session_1"),
    usage: createOpenCodeUsageState(),
    refreshContext: vi.fn(),
    onDone: vi.fn(),
    onExecutionStarted: vi.fn(),
    onExecutionSucceeded: vi.fn(),
    onPermission: vi.fn(),
    onQuestion: vi.fn(),
});

describe("handleOpenCodeEvent questions", () => {
    it("maps form.created questions into question cards", () => {
        const current = eventContext();
        const form = {
            id: "frm_1",
            sessionID: "session_1",
            title: "Questions",
            fields: [
                {
                    key: "q0",
                    type: "multiselect",
                    title: "Plan topic",
                    description: "What should the plan cover?",
                    custom: true,
                    options: [
                        { value: "release", label: "Next release" },
                        { value: "fix", label: "Bug fix" },
                    ],
                },
                {
                    key: "q1",
                    type: "string",
                    title: "Deliverable",
                    description: "How should it be delivered?",
                    custom: true,
                    options: [{ value: "file", label: "Docs file" }],
                },
            ],
        };

        handleOpenCodeEvent({ type: "form.created", data: { form } }, current);

        expect(current.onQuestion).toHaveBeenCalledWith({
            requestID: "frm_1",
            sessionID: "session_1",
            fields: form.fields,
            questions: [
                {
                    header: "Plan topic",
                    question: "What should the plan cover?",
                    options: [
                        { label: "Next release", description: undefined },
                        { label: "Bug fix", description: undefined },
                    ],
                    multiple: true,
                    custom: true,
                },
                {
                    header: "Deliverable",
                    question: "How should it be delivered?",
                    options: [{ label: "Docs file", description: undefined }],
                    multiple: false,
                    custom: true,
                },
            ],
        });
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "question-asked",
            question: {
                requestId: "frm_1",
                sessionId: "session_1",
                questions: expect.any(Array),
            },
        });
    });

    it("encodes form answers using field types and option values", () => {
        const fields = [
            {
                key: "q0",
                type: "multiselect",
                options: [
                    { value: "release", label: "Next release" },
                    { value: "fix", label: "Bug fix" },
                ],
            },
            {
                key: "q1",
                type: "string",
                options: [{ value: "file", label: "Docs file" }],
            },
            { key: "q2", type: "boolean" },
            { key: "q3", type: "integer" },
        ];

        expect(
            buildOpenCodeFormAnswer(fields, [
                ["Next release", "custom item"],
                ["Docs file"],
                ["Yes"],
                ["42"],
            ]),
        ).toEqual({
            q0: ["release", "custom item"],
            q1: "file",
            q2: true,
            q3: 42,
        });
    });

    it("suppresses OpenCode lifecycle events for Axon MCP bridge tools", () => {
        const current = eventContext();

        handleOpenCodeEvent(
            {
                type: "session.tool.called",
                data: {
                    id: "tool-mcp",
                    sessionID: "session_1",
                    name: "mcp__axon__planning_list",
                    input: {},
                },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "session.tool.success",
                data: {
                    id: "tool-mcp",
                    sessionID: "session_1",
                    content: [{ type: "text", text: '{"id":"doc-1"}' }],
                },
            },
            current,
        );

        expect(current.send).not.toHaveBeenCalled();
    });

    it("suppresses the raw question tool lifecycle around the question card", () => {
        const current = eventContext();

        handleOpenCodeEvent(
            {
                type: "session.tool.input.started",
                data: {
                    id: "tool-question",
                    name: "question",
                    sessionID: "session_1",
                },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "session.tool.called",
                data: {
                    id: "tool-question",
                    sessionID: "session_1",
                    input: { questions: [{ question: "Which runtime?" }] },
                },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "session.tool.success",
                data: {
                    id: "tool-question",
                    sessionID: "session_1",
                    content: [{ type: "text", text: "answered" }],
                },
            },
            current,
        );

        expect(current.send).not.toHaveBeenCalled();
    });

    it("forwards a question request to the renderer and pending registry", () => {
        const send = vi.fn();
        const onQuestion = vi.fn();

        handleOpenCodeEvent(
            {
                type: "question.asked",
                data: {
                    requestID: "question_1",
                    sessionID: "session_1",
                    questions: [
                        {
                            header: "Runtime",
                            question: "Which runtime should I use?",
                            options: [
                                { label: "Node", description: "Use Node.js" },
                            ],
                        },
                    ],
                },
            },
            {
                requestId: "request_1",
                sessionID: "session_1",
                send,
                toolInputs: new Map(),
                toolNames: new Map(),
                subagentSessions: createSubagentTracker("session_1"),
                usage: createOpenCodeUsageState(),
                refreshContext: vi.fn(),
                onDone: vi.fn(),
                onExecutionStarted: vi.fn(),
                onExecutionSucceeded: vi.fn(),
                onPermission: vi.fn(),
                onQuestion,
            },
        );

        expect(onQuestion).toHaveBeenCalledWith(
            expect.objectContaining({ requestID: "question_1" }),
        );
        expect(send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "question-asked",
            question: {
                requestId: "question_1",
                sessionId: "session_1",
                questions: expect.any(Array),
            },
        });
    });
});

describe("handleOpenCodeEvent compaction", () => {
    const context = () => ({
        requestId: "request_1",
        sessionID: "session_1",
        send: vi.fn(),
        toolInputs: new Map(),
        toolNames: new Map(),
        subagentSessions: createSubagentTracker("session_1"),
        usage: createOpenCodeUsageState(),
        refreshContext: vi.fn(),
        onDone: vi.fn(),
        onExecutionStarted: vi.fn(),
        onExecutionSucceeded: vi.fn(),
        onPermission: vi.fn(),
        onQuestion: vi.fn(),
    });

    it("reports when compaction ends", () => {
        const current = context();
        handleOpenCodeEvent(
            {
                type: "session.compaction.ended",
                data: {
                    sessionID: "session_1",
                    reason: "auto",
                    text: "summary",
                },
            },
            current,
        );
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "status",
            status: "Context compacted (auto).",
        });
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "usage",
            usage: expect.objectContaining({ contextMeasured: 0 }),
        });
        expect(current.refreshContext).toHaveBeenCalled();
    });

    it("reports the provider error when compaction fails", () => {
        const current = context();
        handleOpenCodeEvent(
            {
                type: "session.compaction.failed",
                data: {
                    sessionID: "session_1",
                    reason: "auto",
                    error: { type: "unknown", message: "model unavailable" },
                },
            },
            current,
        );
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "status",
            status: "Context compaction failed: model unavailable",
        });
    });
});

describe("handleOpenCodeEvent usage", () => {
    const context = () => ({
        requestId: "request_1",
        sessionID: "session_1",
        send: vi.fn(),
        toolInputs: new Map(),
        toolNames: new Map(),
        subagentSessions: createSubagentTracker("session_1"),
        usage: createOpenCodeUsageState(),
        refreshContext: vi.fn(),
        onDone: vi.fn(),
        onExecutionStarted: vi.fn(),
        onExecutionSucceeded: vi.fn(),
        onPermission: vi.fn(),
        onQuestion: vi.fn(),
    });

    it("forwards session usage totals to the renderer", () => {
        const current = context();
        handleOpenCodeEvent(
            {
                type: "session.usage.updated",
                data: {
                    sessionID: "session_1",
                    cost: 0.0125,
                    tokens: {
                        input: 1200,
                        output: 300,
                        reasoning: 40,
                        cache: { read: 800, write: 100 },
                    },
                },
            },
            current,
        );
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "usage",
            usage: {
                inputTokens: 1200,
                outputTokens: 300,
                reasoningTokens: 40,
                cacheReadTokens: 800,
                cacheWriteTokens: 100,
                costUsd: 0.0125,
                contextMeasured: 0,
                contextLimit: 0,
                contextEstimated: false,
            },
        });
        expect(current.refreshContext).toHaveBeenCalled();
    });

    it("sums step usage until session totals arrive", () => {
        const current = context();
        const step = (input: number) =>
            handleOpenCodeEvent(
                {
                    type: "session.step.ended",
                    data: {
                        sessionID: "session_1",
                        cost: 0.001,
                        tokens: { input, output: 20, reasoning: 0 },
                    },
                },
                current,
            );
        step(100);
        step(150);
        expect(current.send).toHaveBeenLastCalledWith({
            requestId: "request_1",
            type: "usage",
            usage: expect.objectContaining({
                inputTokens: 250,
                outputTokens: 40,
            }),
        });

        handleOpenCodeEvent(
            {
                type: "session.usage.updated",
                data: {
                    sessionID: "session_1",
                    cost: 0.5,
                    tokens: { input: 900, output: 90, reasoning: 0 },
                },
            },
            current,
        );
        step(1000);
        expect(current.send).toHaveBeenLastCalledWith({
            requestId: "request_1",
            type: "usage",
            usage: expect.objectContaining({
                inputTokens: 900,
                outputTokens: 90,
                costUsd: 0.5,
            }),
        });
    });
});

describe("handleOpenCodeEvent status and failures", () => {
    it("reads the v2 status object and legacy status string", () => {
        const current = eventContext();

        for (const status of [{ type: "busy" }, "busy"]) {
            handleOpenCodeEvent(
                {
                    type: "session.status",
                    data: { sessionID: "session_1", status },
                },
                current,
            );
        }
        expect(current.send).toHaveBeenCalledTimes(2);
        expect(current.send).toHaveBeenLastCalledWith({
            requestId: "request_1",
            type: "status",
            status: "Working...",
        });

        handleOpenCodeEvent(
            {
                type: "session.status",
                data: { sessionID: "session_1", status: { type: "retry" } },
            },
            current,
        );
        expect(current.send).toHaveBeenLastCalledWith({
            requestId: "request_1",
            type: "status",
            status: "Retrying...",
        });
    });

    it("surfaces structured execution errors", () => {
        const current = eventContext();
        handleOpenCodeEvent(
            {
                type: "session.execution.failed",
                data: {
                    sessionID: "session_1",
                    error: {
                        type: "provider",
                        message: "provider unavailable",
                    },
                },
            },
            current,
        );

        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "error",
            error: "provider unavailable",
        });
        expect(current.onDone).toHaveBeenCalledTimes(1);
        expect(current.usage.usage.inputTokens).toBe(0);
    });

    it("keeps retryable step failures alive and records their usage", () => {
        const current = eventContext();
        handleOpenCodeEvent(
            {
                type: "session.step.failed",
                data: {
                    sessionID: "session_1",
                    error: { type: "unknown", message: "overloaded" },
                    cost: 0.01,
                    tokens: { input: 100, output: 20 },
                },
            },
            current,
        );

        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "status",
            status: "Step failed: overloaded",
        });
        expect(current.send).toHaveBeenLastCalledWith({
            requestId: "request_1",
            type: "usage",
            usage: expect.objectContaining({
                inputTokens: 100,
                outputTokens: 20,
                costUsd: 0.01,
            }),
        });
        expect(current.refreshContext).toHaveBeenCalled();
        expect(current.onDone).not.toHaveBeenCalled();
    });

    it("reads a structured error from a failed tool result", () => {
        const current = eventContext();
        handleOpenCodeEvent(
            {
                type: "session.tool.input.started",
                data: { sessionID: "session_1", id: "tool_1", name: "bash" },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "session.tool.called",
                data: {
                    sessionID: "session_1",
                    id: "tool_1",
                    input: { command: "pwd" },
                },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "session.tool.failed",
                data: {
                    sessionID: "session_1",
                    id: "tool_1",
                    error: { type: "permission", message: "permission denied" },
                },
            },
            current,
        );

        expect(current.send).toHaveBeenLastCalledWith({
            requestId: "request_1",
            type: "tool-result",
            tool: expect.objectContaining({ id: "tool_1", name: "bash" }),
            toolResult: {
                callId: "tool_1",
                ok: false,
                message: "permission denied",
            },
        });
    });
});

describe("handleOpenCodeEvent subagent requests", () => {
    const linkSubagent = (
        current: ReturnType<typeof eventContext>,
        childID: string,
        parentID: string,
    ) => {
        handleOpenCodeEvent(
            {
                type: "session.created",
                data: { sessionID: childID, parentID },
            },
            current,
        );
    };

    it("routes a child approval through the parent run and keeps child tools hidden", () => {
        const current = eventContext();
        linkSubagent(current, "child_1", "session_1");

        handleOpenCodeEvent(
            {
                type: "session.tool.input.started",
                data: { sessionID: "child_1", id: "child_tool", name: "bash" },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "session.tool.called",
                data: {
                    sessionID: "child_1",
                    id: "child_tool",
                    input: { command: "ls" },
                },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "permission.asked",
                data: {
                    id: "perm_1",
                    sessionID: "child_1",
                    action: "shell",
                    resources: ["ls -la"],
                    source: {
                        type: "tool",
                        messageID: "msg_1",
                        id: "child_tool",
                    },
                },
            },
            current,
        );

        expect(current.send).toHaveBeenCalledTimes(1);
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "tool-proposed",
            tool: expect.objectContaining({
                id: "child_tool",
                name: "bash",
                permissionOnly: true,
                arguments: { command: "ls -la" },
            }),
        });
        expect(current.onPermission).toHaveBeenCalledWith(
            expect.objectContaining({
                id: "perm_1",
                sessionID: "child_1",
            }),
            "child_tool",
        );
    });

    it("accepts questions from nested subagents", () => {
        const current = eventContext();
        linkSubagent(current, "child_1", "session_1");
        linkSubagent(current, "grandchild_1", "child_1");

        handleOpenCodeEvent(
            {
                type: "question.asked",
                data: {
                    requestID: "question_child",
                    sessionID: "grandchild_1",
                    questions: [{ question: "Continue?" }],
                },
            },
            current,
        );

        expect(current.onQuestion).toHaveBeenCalledWith(
            expect.objectContaining({
                requestID: "question_child",
                sessionID: "grandchild_1",
            }),
        );
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "question-asked",
            question: {
                requestId: "question_child",
                sessionId: "grandchild_1",
                questions: [{ question: "Continue?" }],
            },
        });
    });

    it("ignores other conversations and child terminal events", () => {
        const current = eventContext();
        linkSubagent(current, "child_1", "session_1");
        linkSubagent(current, "other_child", "other_root");

        for (const event of [
            {
                type: "permission.asked",
                data: {
                    id: "p",
                    sessionID: "other_child",
                    action: "shell",
                    resources: ["ls"],
                },
            },
            {
                type: "question.asked",
                data: {
                    requestID: "q",
                    sessionID: "other_child",
                    questions: [{ question: "?" }],
                },
            },
            {
                type: "session.execution.failed",
                data: { sessionID: "child_1", error: "child failed" },
            },
            {
                type: "session.execution.succeeded",
                data: { sessionID: "child_1" },
            },
            {
                type: "session.text.delta",
                data: { sessionID: "child_1", delta: "hidden" },
            },
        ]) {
            handleOpenCodeEvent(event, current);
        }

        expect(current.send).not.toHaveBeenCalled();
        expect(current.onPermission).not.toHaveBeenCalled();
        expect(current.onQuestion).not.toHaveBeenCalled();
        expect(current.onDone).not.toHaveBeenCalled();
    });
});

describe("handleOpenCodeEvent background wakeups", () => {
    it("routes execution boundaries through lifecycle callbacks", () => {
        const current = eventContext();

        handleOpenCodeEvent(
            {
                type: "session.execution.started",
                data: { sessionID: "session_1" },
            },
            current,
        );
        handleOpenCodeEvent(
            {
                type: "session.execution.succeeded",
                data: { sessionID: "session_1" },
            },
            current,
        );

        expect(current.onExecutionStarted).toHaveBeenCalledTimes(1);
        expect(current.onExecutionSucceeded).toHaveBeenCalledTimes(1);
        expect(current.onDone).not.toHaveBeenCalled();
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "status",
            status: "Thinking...",
        });
    });

    it("announces a background subagent result without copying provider XML", () => {
        const current = eventContext();

        handleOpenCodeEvent(
            {
                type: "session.synthetic",
                data: {
                    sessionID: "session_1",
                    text: '<background-result kind="subagent" sessionID="child_1">\ndone\n</background-result>',
                },
            },
            current,
        );

        expect(current.send).toHaveBeenCalledTimes(1);
        expect(current.send).toHaveBeenCalledWith({
            requestId: "request_1",
            type: "status",
            status: "Background subagent finished.",
        });
    });

    it("keeps other synthetic notifications out of the transcript", () => {
        const current = eventContext();
        handleOpenCodeEvent(
            {
                type: "session.synthetic",
                data: { sessionID: "session_1", text: "Scheduled reminder" },
            },
            current,
        );

        expect(current.send).not.toHaveBeenCalled();
    });
});
