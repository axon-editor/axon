/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    AgentActionResult,
    AgentCancelRequest,
    AgentConversationInfo,
    AgentEvent,
    AgentInfo,
    AgentOpenRequest,
    AgentOpenResult,
    AgentSendMessageRequest,
    AgentSendMessageResult,
} from "@axon/agent-api";

export type {
    AgentActionResult,
    AgentCancelRequest,
    AgentConversationInfo,
    AgentEvent,
    AgentInfo,
    AgentOpenRequest,
    AgentOpenResult,
    AgentSendMessageRequest,
    AgentSendMessageResult,
};

export type AgentApiHostPayload =
    | { operation: "listAgents" }
    | { operation: "open"; request: AgentOpenRequest }
    | { operation: "sendMessage"; request: AgentSendMessageRequest }
    | { operation: "cancel"; request: AgentCancelRequest }
    | { operation: "listConversations" }
    | { operation: "getActiveConversation" };

export type AgentApiHostRequest = AgentApiHostPayload & {
    requestId: string;
    extensionId: string;
};

export interface AgentApiHostResult {
    ok: boolean;
    message: string;
    agent?: AgentInfo;
    agents?: AgentInfo[];
    conversationId?: string;
    runId?: string;
    conversation?: AgentConversationInfo | null;
    conversations?: AgentConversationInfo[];
}

export interface AgentApiHostResponse {
    requestId: string;
    result: AgentApiHostResult;
}

export interface AgentApiEventMessage {
    extensionId: string;
    event: AgentEvent;
}
