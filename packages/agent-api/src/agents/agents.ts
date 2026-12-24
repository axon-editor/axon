/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Agent API contract. Extensions send serializable prompts and tool requests;
// Axon owns the chat surface, conversation persistence, streaming timeline, tool
// cards, approvals, and model provider routing. This package is separate from
// the extension lifecycle contract so agent ownership stays with its own API.

export interface AgentDisposable {
    dispose(): void;
}

export interface AgentInfo {
    id: string;
    title: string;
    description?: string;
    view?: string;
}

export interface AgentOpenRequest {
    agentId?: string;
    conversationId?: string;
    prompt?: string;
}

export interface AgentOpenResult {
    ok: boolean;
    message: string;
    agent?: AgentInfo;
    conversationId?: string;
    runId?: string;
}

export interface AgentSendMessageRequest {
    agentId?: string;
    conversationId?: string;
    prompt: string;
}

export interface AgentSendMessageResult {
    ok: boolean;
    message: string;
    conversationId?: string;
    runId?: string;
}

export interface AgentCancelRequest {
    runId?: string;
    conversationId?: string;
}

export interface AgentActionResult {
    ok: boolean;
    message: string;
}

export interface AgentConversationInfo {
    id: string;
    title: string;
    createdAt: number;
    updatedAt: number;
    pinned: boolean;
    active: boolean;
    messageCount: number;
}

export interface AgentToolParameter {
    type: "string" | "number" | "boolean";
    description: string;
    enum?: string[];
}

export interface AgentToolDefinition {
    name: string;
    title: string;
    description: string;
    parameters?: Record<string, AgentToolParameter>;
    required?: string[];
    requiresApproval?: boolean;
}

export interface AgentToolCall {
    callId: string;
    toolName: string;
    arguments: Record<string, unknown>;
}

export interface AgentToolResult {
    ok: boolean;
    message?: string;
    result?: string;
}

export type AgentToolHandler = (
    call: AgentToolCall,
) => AgentToolResult | Promise<AgentToolResult>;

export type AgentEventType =
    | "run-started"
    | "status"
    | "delta"
    | "thought"
    | "tool-proposed"
    | "tool-result"
    | "run-finished"
    | "run-cancelled"
    | "error";

export interface AgentEvent {
    type: AgentEventType;
    runId: string;
    conversationId?: string;
    delta?: string;
    thought?: string;
    status?: string;
    tool?: AgentToolCall;
    result?: AgentToolResult;
    message?: string;
    error?: string;
}

export interface AgentRegistry {
    listAgents(): Promise<AgentInfo[]>;
    open(request?: AgentOpenRequest): Promise<AgentOpenResult>;
    sendMessage(
        request: AgentSendMessageRequest,
    ): Promise<AgentSendMessageResult>;
    cancel(request?: AgentCancelRequest): Promise<AgentActionResult>;
    listConversations(): Promise<AgentConversationInfo[]>;
    getActiveConversation(): Promise<AgentConversationInfo | null>;
    registerTool(
        definition: AgentToolDefinition,
        handler: AgentToolHandler,
    ): AgentDisposable;
    onEvent(listener: (event: AgentEvent) => void): AgentDisposable;
}
