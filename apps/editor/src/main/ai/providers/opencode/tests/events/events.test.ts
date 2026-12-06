/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi } from "vitest";
import { handleOpenCodeEvent } from "../../run/events";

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
