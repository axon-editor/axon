/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type AgentMessage,
    type AgentQuestionState,
} from "../../types/agentConversation";

export function upsertAgentQuestion(
    message: AgentMessage,
    question: AgentQuestionState,
): AgentMessage {
    const timeline = message.timeline ?? [];
    const existing = timeline.find(
        (entry) =>
            entry.kind === "question" &&
            entry.question.requestId === question.requestId,
    );
    if (!existing) {
        return {
            ...message,
            timeline: [
                ...timeline,
                {
                    id: `question-${question.requestId}`,
                    kind: "question",
                    question,
                },
            ],
        };
    }

    return {
        ...message,
        timeline: timeline.map((entry) =>
            entry.kind === "question" &&
            entry.question.requestId === question.requestId
                ? { ...entry, question: { ...entry.question, ...question } }
                : entry,
        ),
    };
}
