/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef } from "react";
import type {
    AgentActionResult,
    AgentCancelRequest,
    AgentConversationInfo,
    AgentEvent,
    AgentOpenRequest,
    AgentOpenResult,
    AgentSendMessageRequest,
    AgentSendMessageResult,
} from "@axon/agent-api";
import { type AiActionId } from "@axon-editor/shared/ai/ai";
import { AXON_AGENT_LOCAL_AGENT_ID } from "../../../lib/contribution";
import { registerAgentRendererController } from "@axon-editor/workbench/contrib/agent/host/agentController";
import { type AgentSendMessageOutcome } from "../../conversation/hooks/useAgentSendMessage";
import { type AgentConversationSession } from "../../conversation/hooks/useAgentConversationSession";

interface UseAgentSidebarControllerOptions {
    activeStreamId: string | null;
    cancelActiveStream: () => Promise<void>;
    runAgent: (
        action?: AiActionId,
        prompt?: string,
    ) => Promise<AgentSendMessageOutcome>;
    session: AgentConversationSession;
}

interface RunOwnership {
    extensionId: string;
    conversationId?: string;
}

const conversationInfo = (
    conversation: {
        id: string;
        title: string;
        createdAt: number;
        updatedAt: number;
        pinned: boolean;
        messages: unknown[];
    },
    activeId: string,
): AgentConversationInfo => ({
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    pinned: conversation.pinned,
    active: conversation.id === activeId,
    messageCount: conversation.messages.length,
});

const toAgentEvent = (
    event: Parameters<Parameters<typeof window.axon.onAiChatStreamEvent>[0]>[0],
    owner: RunOwnership,
): AgentEvent | null => {
    const base = {
        runId: event.requestId,
        conversationId: owner.conversationId,
    };
    if (event.type === "status" && event.status) {
        return { ...base, type: "status", status: event.status };
    }
    if (event.type === "delta" && event.delta) {
        return { ...base, type: "delta", delta: event.delta };
    }
    if (event.type === "thought" && event.thought) {
        return { ...base, type: "thought", thought: event.thought };
    }
    if (event.type === "tool-proposed" && event.tool) {
        return {
            ...base,
            type: "tool-proposed",
            tool: {
                callId: event.tool.id,
                toolName: event.tool.name,
                arguments: event.tool.arguments,
            },
        };
    }
    if (event.type === "tool-result" && event.tool) {
        return {
            ...base,
            type: "tool-result",
            tool: {
                callId: event.tool.id,
                toolName: event.tool.name,
                arguments: event.tool.arguments,
            },
            result: {
                ok: event.toolResult?.ok ?? false,
                message: event.toolResult?.message,
                result: event.toolResult?.result,
            },
        };
    }
    if (event.type === "done") return { ...base, type: "run-finished" };
    if (event.type === "cancelled") return { ...base, type: "run-cancelled" };
    if (event.type === "error") {
        return {
            ...base,
            type: "error",
            error: event.error,
            message: event.error,
        };
    }
    return null;
};

export const useAgentSidebarController = ({
    activeStreamId,
    cancelActiveStream,
    runAgent,
    session,
}: UseAgentSidebarControllerOptions) => {
    const sessionRef = useRef(session);
    sessionRef.current = session;
    const runAgentRef = useRef(runAgent);
    runAgentRef.current = runAgent;
    const activeStreamIdRef = useRef(activeStreamId);
    activeStreamIdRef.current = activeStreamId;
    const cancelActiveStreamRef = useRef(cancelActiveStream);
    cancelActiveStreamRef.current = cancelActiveStream;
    const runOwnersRef = useRef(new Map<string, RunOwnership>());

    useEffect(() => {
        return window.axon.onAiChatStreamEvent((event) => {
            const owner = runOwnersRef.current.get(event.requestId);
            if (!owner) return;
            const mapped = toAgentEvent(event, owner);
            if (mapped) {
                // Only runs started through the Agent API have an owner entry, so
                // normal sidebar chats never leak stream events to extensions.
                window.axon.reportAgentApiEvent({
                    extensionId: owner.extensionId,
                    event: mapped,
                });
            }
            if (
                event.type === "done" ||
                event.type === "cancelled" ||
                event.type === "error"
            ) {
                runOwnersRef.current.delete(event.requestId);
            }
        });
    }, []);

    const controller = useMemo(() => {
        const startRun = async (
            extensionId: string,
            prompt: string,
        ): Promise<AgentSendMessageOutcome> => {
            const currentSession = sessionRef.current;
            if (!currentSession.conversationReady) {
                return {
                    ok: false,
                    message: "The agent conversation is not ready.",
                };
            }
            const outcome = await runAgentRef.current("agent", prompt);
            if (outcome.ok && outcome.runId) {
                const conversationId =
                    outcome.conversationId ??
                    currentSession.activeConversation.id;
                runOwnersRef.current.set(outcome.runId, {
                    extensionId,
                    conversationId,
                });
                window.axon.reportAgentApiEvent({
                    extensionId,
                    event: {
                        type: "run-started",
                        runId: outcome.runId,
                        conversationId,
                    },
                });
                return { ...outcome, conversationId };
            }
            return outcome;
        };

        const open = async (
            extensionId: string,
            request: AgentOpenRequest,
        ): Promise<AgentOpenResult> => {
            if (
                request.agentId &&
                request.agentId !== AXON_AGENT_LOCAL_AGENT_ID
            ) {
                return {
                    ok: false,
                    message: `Unknown agent "${request.agentId}".`,
                };
            }
            const currentSession = sessionRef.current;
            if (
                request.conversationId &&
                request.conversationId !== currentSession.activeConversation.id
            ) {
                if (request.prompt) {
                    return {
                        ok: false,
                        message:
                            "Switch to the target conversation before sending a prompt.",
                    };
                }
                await currentSession.switchConversation(request.conversationId);
                return {
                    ok: true,
                    message: "Opened agent conversation.",
                    conversationId: request.conversationId,
                };
            }
            if (!request.prompt) {
                return {
                    ok: true,
                    message: "Opened agent.",
                    conversationId: currentSession.activeConversation.id,
                };
            }
            const outcome = await startRun(extensionId, request.prompt);
            return {
                ok: outcome.ok,
                message: outcome.message,
                conversationId:
                    outcome.conversationId ??
                    currentSession.activeConversation.id,
                runId: outcome.runId,
            };
        };

        const sendMessage = async (
            extensionId: string,
            request: AgentSendMessageRequest,
        ): Promise<AgentSendMessageResult> => {
            if (
                request.agentId &&
                request.agentId !== AXON_AGENT_LOCAL_AGENT_ID
            ) {
                return {
                    ok: false,
                    message: `Unknown agent "${request.agentId}".`,
                };
            }
            const currentSession = sessionRef.current;
            if (
                request.conversationId &&
                request.conversationId !== currentSession.activeConversation.id
            ) {
                return {
                    ok: false,
                    message:
                        "Switch to the target conversation before sending.",
                };
            }
            const outcome = await startRun(extensionId, request.prompt);
            return {
                ok: outcome.ok,
                message: outcome.message,
                conversationId:
                    outcome.conversationId ??
                    currentSession.activeConversation.id,
                runId: outcome.runId,
            };
        };

        const cancel = async (
            _extensionId: string,
            request: AgentCancelRequest,
        ): Promise<AgentActionResult> => {
            const currentSession = sessionRef.current;
            if (
                request.conversationId &&
                request.conversationId !== currentSession.activeConversation.id
            ) {
                return {
                    ok: false,
                    message: "The requested conversation is not active.",
                };
            }
            if (request.runId && activeStreamIdRef.current !== request.runId) {
                return {
                    ok: false,
                    message: `Agent run ${request.runId} is not active.`,
                };
            }
            await cancelActiveStreamRef.current();
            if (request.runId) runOwnersRef.current.delete(request.runId);
            return { ok: true, message: "Cancelled agent run." };
        };

        const listConversations = async () => {
            const currentSession = sessionRef.current;
            const activeId = currentSession.conversationState.activeId;
            return currentSession.conversationState.conversations.map(
                (conversation) => conversationInfo(conversation, activeId),
            );
        };

        const getActiveConversation = async () => {
            const currentSession = sessionRef.current;
            const activeId = currentSession.conversationState.activeId;
            const active = currentSession.conversationState.conversations.find(
                (conversation) => conversation.id === activeId,
            );
            return active ? conversationInfo(active, activeId) : null;
        };

        return {
            open,
            sendMessage,
            cancel,
            listConversations,
            getActiveConversation,
        };
    }, []);

    useEffect(() => registerAgentRendererController(controller), [controller]);
};
