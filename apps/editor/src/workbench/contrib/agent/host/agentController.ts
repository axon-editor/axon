/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    AgentActionResult,
    AgentCancelRequest,
    AgentConversationInfo,
    AgentOpenRequest,
    AgentOpenResult,
    AgentSendMessageRequest,
    AgentSendMessageResult,
} from "@axon/agent-api";

export interface AgentRendererController {
    open(
        extensionId: string,
        request: AgentOpenRequest,
    ): Promise<AgentOpenResult>;
    sendMessage(
        extensionId: string,
        request: AgentSendMessageRequest,
    ): Promise<AgentSendMessageResult>;
    cancel(
        extensionId: string,
        request: AgentCancelRequest,
    ): Promise<AgentActionResult>;
    listConversations(): Promise<AgentConversationInfo[]>;
    getActiveConversation(): Promise<AgentConversationInfo | null>;
}

const CONTROLLER_WAIT_TIMEOUT_MS = 4000;

let activeController: AgentRendererController | null = null;
const waiters = new Set<(controller: AgentRendererController | null) => void>();

export const registerAgentRendererController = (
    controller: AgentRendererController,
) => {
    activeController = controller;
    // Resolve every pending open/send wait with the newly mounted sidebar
    // controller. Copy the set first because resolving mutates it.
    for (const waiter of Array.from(waiters)) {
        waiters.delete(waiter);
        waiter(controller);
    }
    return () => {
        if (activeController === controller) activeController = null;
    };
};

export const getAgentRendererController = () => activeController;

export const waitForAgentRendererController = (
    timeoutMs = CONTROLLER_WAIT_TIMEOUT_MS,
): Promise<AgentRendererController | null> => {
    if (activeController) return Promise.resolve(activeController);
    return new Promise((resolve) => {
        let settled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const waiter = (controller: AgentRendererController | null) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(controller);
        };
        waiters.add(waiter);
        timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            waiters.delete(waiter);
            resolve(null);
        }, timeoutMs);
    });
};
