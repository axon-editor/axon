/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { handleOpenCodeEvent } from "../../run/events";
import { createOpenCodeUsageState } from "../../run/usage/state/createUsageState";

describe("handleOpenCodeEvent questions", () => {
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
              options: [{ label: "Node", description: "Use Node.js" }],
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
        usage: createOpenCodeUsageState(),
        refreshContext: vi.fn(),
        onDone: vi.fn(),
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
    usage: createOpenCodeUsageState(),
    refreshContext: vi.fn(),
    onDone: vi.fn(),
    onPermission: vi.fn(),
    onQuestion: vi.fn(),
  });

  it("reports when compaction ends", () => {
    const current = context();
    handleOpenCodeEvent(
      {
        type: "session.compaction.ended",
        data: { sessionID: "session_1", reason: "auto", text: "summary" },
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
    usage: createOpenCodeUsageState(),
    refreshContext: vi.fn(),
    onDone: vi.fn(),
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
      usage: expect.objectContaining({ inputTokens: 250, outputTokens: 40 }),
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
