/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type Dispatch, type SetStateAction } from "react";
import {
    type AiActionId,
    type AiChatStreamStarted,
    type AiModelInfo,
    type AiUiState,
} from "@axon-editor/shared/ai/ai";
import { defaultPromptForAction } from "../../../lib/actions/agentActions";
import { type AgentMessage, isGreetingPrompt } from "../../../lib/conversation";
import { conversationContext } from "../../../lib/conversation/context";
import {
    type AgentWorkbenchContextInput,
    buildContextFile,
    collectGitDiffForAgent,
} from "../../../lib/helpers/agentWorkbenchHelpers";

// Renderer-side rejections arrive with Electron's invoke channel prefix; strip
// it so the failed assistant turn shows only the actionable cause.
function chatStartErrorMessage(error: unknown) {
    if (!(error instanceof Error)) return "Axon Agent could not start.";
    const message = error.message.replace(
        /^Error invoking remote method '[^']+': (?:Error: )?/,
        "",
    );
    return message || "Axon Agent could not start.";
}

interface Params {
    action: AiActionId;
    backendSessionId?: string;
    busy: boolean;
    canChat: boolean;
    context: AgentWorkbenchContextInput;
    conversationId: string;
    conversationReady: boolean;
    folderPath: string | null;
    messages: AgentMessage[];
    prompt: string;
    selectedModel: string;
    selectedModelInfo?: AiModelInfo;
    uiState: AiUiState;
    beginStream: (requestId: string, messageId: number) => void;
    pinToBottom: () => void;
    selectAction: (action: AiActionId) => void;
    setBusy: (busy: boolean) => void;
    setMessages: Dispatch<SetStateAction<AgentMessage[]>>;
    setPrompt: Dispatch<SetStateAction<string>>;
}

export interface AgentSendMessageOutcome {
    ok: boolean;
    message: string;
    conversationId?: string;
    runId?: string;
}

// Sending owns the message ids, the greeting shortcut, the Git diff context,
// and the stream handshake. Keeping it out of the sidebar component means the
// surface only wires state to UI instead of also implementing the send flow.
export function useAgentSendMessage({
    action,
    backendSessionId,
    busy,
    canChat,
    context,
    conversationId,
    conversationReady,
    folderPath,
    messages,
    prompt,
    selectedModel,
    selectedModelInfo,
    uiState,
    beginStream,
    pinToBottom,
    selectAction,
    setBusy,
    setMessages,
    setPrompt,
}: Params) {
    return async (
        nextAction = action,
        nextPrompt = prompt,
    ): Promise<AgentSendMessageOutcome> => {
        const finalPrompt =
            nextPrompt.trim() || defaultPromptForAction(nextAction);
        if (!finalPrompt || busy || !canChat || !conversationReady) {
            return {
                ok: false,
                message: busy ? "Agent is busy." : "Agent is not ready.",
                conversationId,
            };
        }

        selectAction(nextAction);

        const userMessage: AgentMessage = {
            id: Date.now(),
            role: "user",
            content: finalPrompt,
        };
        setMessages((current) => [...current, userMessage]);
        setPrompt("");
        setBusy(true);
        // Sending is an explicit request for the latest message, even if the user
        // had scrolled up to re-read something before composing.
        pinToBottom();

        if (
            messages.length === 0 &&
            (nextAction === "agent" || nextAction === "ask") &&
            isGreetingPrompt(finalPrompt)
        ) {
            setMessages((current) => [
                ...current,
                {
                    id: Date.now() + 1,
                    role: "assistant",
                    content: "What are we working on in Axon today?",
                    action: nextAction,
                },
            ]);
            setBusy(false);
            return {
                ok: true,
                message: "Handled greeting.",
                conversationId,
            };
        }

        const assistantMessageId = Date.now() + 1;
        setMessages((current) => [
            ...current,
            {
                id: assistantMessageId,
                role: "assistant",
                content: "",
                action: nextAction,
            },
        ]);

        const gitDiff =
            folderPath &&
            (nextAction === "review-git-diff" ||
                nextAction === "draft-commit-message")
                ? await collectGitDiffForAgent(folderPath, context.gitChanges)
                : undefined;

        let started: AiChatStreamStarted;
        try {
            started = await window.axon.runAiChatStream({
                action: nextAction,
                prompt: finalPrompt,
                folderPath,
                activeFilePath: context.activeFilePath,
                files: buildContextFile(context),
                diagnostics: context.diagnostics,
                gitChanges: context.gitChanges,
                conversation: conversationContext(messages),
                conversationId,
                backendSessionId,
                gitDiff,
                model: selectedModel,
                ...(selectedModelInfo?.backend === "opencode"
                    ? {
                          backend: "opencode" as const,
                          providerID: selectedModelInfo.providerID,
                          modelID: selectedModelInfo.modelID,
                      }
                    : {}),
                uiState,
                workspaceContext: context.workspaceContext ?? undefined,
            });
        } catch (error) {
            // A rejected invoke used to leave the assistant bubble empty with busy
            // stuck on, so surface the failure as that turn's message and unlock
            // the composer for a retry.
            setMessages((current) =>
                current.map((message) =>
                    message.id === assistantMessageId
                        ? { ...message, content: chatStartErrorMessage(error) }
                        : message,
                ),
            );
            setBusy(false);
            return {
                ok: false,
                message: chatStartErrorMessage(error),
                conversationId,
            };
        }

        if (!started.success) {
            setMessages((current) =>
                current.map((message) =>
                    message.id === assistantMessageId
                        ? {
                              ...message,
                              content:
                                  started.message ??
                                  "Axon Agent could not start.",
                          }
                        : message,
                ),
            );
            setBusy(false);
            return {
                ok: false,
                message: started.message ?? "Axon Agent could not start.",
                conversationId,
            };
        }

        beginStream(started.requestId, assistantMessageId);
        return {
            ok: true,
            message: "Started agent run.",
            conversationId,
            runId: started.requestId,
        };
    };
}
