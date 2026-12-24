/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useCallback, useEffect } from "react";
import type { AgentConversationInfo } from "@axon/agent-api";
import type {
    AgentApiHostRequest,
    AgentApiHostResult,
} from "@axon-editor/shared/agent/agentApi";
import {
    getAgentRendererController,
    waitForAgentRendererController,
} from "./agentController";

interface UseAgentApiHostOptions {
    folderPath: string | null;
    setAgentSidebarOpen: (open: boolean) => void;
}

const conversationInfoFromRecord = (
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

export const useAgentApiHost = ({
    folderPath,
    setAgentSidebarOpen,
}: UseAgentApiHostOptions) => {
    const loadStoredConversations = useCallback(async () => {
        if (!folderPath) return [] as AgentConversationInfo[];
        // Conversation metadata can be read directly from the workspace snapshot
        // when the sidebar is closed, so listing does not force the panel open.
        const snapshot = await window.axon
            .loadAgentConversations(folderPath)
            .catch(() => null);
        if (!snapshot) return [];
        return snapshot.conversations.map((conversation) =>
            conversationInfoFromRecord(conversation, snapshot.activeId),
        );
    }, [folderPath]);

    const handleRequest = useCallback(
        async (request: AgentApiHostRequest) => {
            const respond = (result: AgentApiHostResult) => {
                // Main holds the extension call open until this result arrives, so
                // every branch must report success or failure explicitly.
                window.axon.reportAgentApiResult(request.requestId, result);
            };

            if (request.operation === "open") {
                setAgentSidebarOpen(true);
                const controller = await waitForAgentRendererController();
                if (!controller) {
                    respond({
                        ok: false,
                        message: "The agent sidebar did not open.",
                    });
                    return;
                }
                const result = await controller.open(
                    request.extensionId,
                    request.request,
                );
                respond({
                    ok: result.ok,
                    message: result.message,
                    agent: result.agent,
                    conversationId: result.conversationId,
                    runId: result.runId,
                });
                return;
            }

            if (request.operation === "sendMessage") {
                setAgentSidebarOpen(true);
                const controller = await waitForAgentRendererController();
                if (!controller) {
                    respond({
                        ok: false,
                        message: "The agent sidebar did not open.",
                    });
                    return;
                }
                const result = await controller.sendMessage(
                    request.extensionId,
                    request.request,
                );
                respond({
                    ok: result.ok,
                    message: result.message,
                    conversationId: result.conversationId,
                    runId: result.runId,
                });
                return;
            }

            if (request.operation === "cancel") {
                const controller = getAgentRendererController();
                if (!controller) {
                    respond({
                        ok: false,
                        message: "The agent sidebar is not open.",
                    });
                    return;
                }
                const result = await controller.cancel(
                    request.extensionId,
                    request.request,
                );
                respond({ ok: result.ok, message: result.message });
                return;
            }

            if (request.operation === "listConversations") {
                const controller = getAgentRendererController();
                const conversations = controller
                    ? await controller.listConversations()
                    : await loadStoredConversations();
                respond({
                    ok: true,
                    message: "Listed agent conversations.",
                    conversations,
                });
                return;
            }

            const controller = getAgentRendererController();
            if (controller) {
                const active = await controller.getActiveConversation();
                respond({
                    ok: true,
                    message: "Active agent conversation.",
                    conversation: active,
                });
                return;
            }
            const stored = await loadStoredConversations();
            respond({
                ok: true,
                message: "Active agent conversation.",
                conversation:
                    stored.find((conversation) => conversation.active) ?? null,
            });
        },
        [loadStoredConversations, setAgentSidebarOpen],
    );

    useEffect(() => {
        const cleanup = window.axon.onAgentApiRequest((request) => {
            // Keep the IPC listener synchronous while the async handler waits for the
            // sidebar controller and reports the final result.
            void handleRequest(request);
        });
        return cleanup;
    }, [handleRequest]);
};
