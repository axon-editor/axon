/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "node:crypto";
import type {
    AgentActionResult,
    AgentConversationInfo,
    AgentDisposable,
    AgentEvent,
    AgentInfo,
    AgentOpenRequest,
    AgentOpenResult,
    AgentSendMessageRequest,
    AgentSendMessageResult,
    AgentToolDefinition,
    AgentToolHandler,
} from "@axon/agent-api";
import type {
    AgentApiHostPayload,
    AgentApiHostRequest,
    AgentApiHostResult,
} from "../../../../shared/agent/agentApi";
import { createRendererRequestHost } from "../../../extensions/host/bridge/rendererRequestHost";
import {
    isReservedAgentToolName,
    registerAgentTool,
    releaseAgentTools,
} from "../../tools/registry";

const AGENT_REQUEST_TIMEOUT_MS = 5000;

interface RunOwnership {
    extensionId: string;
    rendererId: number;
    conversationId?: string;
}

interface ConversationOwnership {
    extensionId: string;
    rendererId: number;
}

export interface AgentHostDependencies {
    sendToRenderer: (
        rendererId: number,
        request: AgentApiHostRequest,
    ) => boolean;
    listAgents: () => Promise<AgentInfo[]>;
}

export interface AgentHost {
    listAgents(): Promise<AgentInfo[]>;
    open(
        extensionId: string,
        rendererId: number | null,
        request: unknown,
    ): Promise<AgentOpenResult>;
    sendMessage(
        extensionId: string,
        rendererId: number | null,
        request: unknown,
    ): Promise<AgentSendMessageResult>;
    cancel(
        extensionId: string,
        rendererId: number | null,
        request: unknown,
    ): Promise<AgentActionResult>;
    listConversations(
        extensionId: string,
        rendererId: number | null,
    ): Promise<AgentConversationInfo[]>;
    getActiveConversation(
        extensionId: string,
        rendererId: number | null,
    ): Promise<AgentConversationInfo | null>;
    registerTool(
        extensionId: string,
        definition: unknown,
        handler: AgentToolHandler,
    ): AgentDisposable;
    onEvent(
        extensionId: string,
        listener: (event: AgentEvent) => void,
    ): AgentDisposable;
    handleResult(rendererId: number, payload: unknown): void;
    handleEvent(rendererId: number, payload: unknown): void;
    releaseExtension(extensionId: string): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

const readOptionalString = (
    raw: unknown,
    label: string,
): { ok: true; value: string | undefined } | { ok: false; message: string } => {
    if (raw === undefined) return { ok: true, value: undefined };
    if (typeof raw !== "string" || raw.trim() === "") {
        return { ok: false, message: `${label} must be a non-empty string.` };
    }
    return { ok: true, value: raw.trim() };
};

const normalizeOpenRequest = (
    raw: unknown,
): { ok: true; request: AgentOpenRequest } | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "An agent open request must be an object.",
        };
    }
    const agentId = readOptionalString(raw.agentId, "Agent id");
    if (!agentId.ok) return agentId;
    const conversationId = readOptionalString(
        raw.conversationId,
        "Conversation id",
    );
    if (!conversationId.ok) return conversationId;
    const prompt = readOptionalString(raw.prompt, "Agent prompt");
    if (!prompt.ok) return prompt;
    return {
        ok: true,
        request: {
            agentId: agentId.value,
            conversationId: conversationId.value,
            prompt: prompt.value,
        },
    };
};

const normalizeSendRequest = (
    raw: unknown,
):
    | { ok: true; request: AgentSendMessageRequest }
    | { ok: false; message: string } => {
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "An agent message request must be an object.",
        };
    }
    const prompt = readOptionalString(raw.prompt, "Agent prompt");
    if (!prompt.ok) return prompt;
    if (!prompt.value)
        return { ok: false, message: "Agent prompt is required." };
    const agentId = readOptionalString(raw.agentId, "Agent id");
    if (!agentId.ok) return agentId;
    const conversationId = readOptionalString(
        raw.conversationId,
        "Conversation id",
    );
    if (!conversationId.ok) return conversationId;
    return {
        ok: true,
        request: {
            prompt: prompt.value,
            agentId: agentId.value,
            conversationId: conversationId.value,
        },
    };
};

const normalizeCancelRequest = (
    raw: unknown,
):
    | { ok: true; request: { runId?: string; conversationId?: string } }
    | { ok: false; message: string } => {
    if (raw === undefined || raw === null) return { ok: true, request: {} };
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "An agent cancel request must be an object.",
        };
    }
    const runId = readOptionalString(raw.runId, "Run id");
    if (!runId.ok) return runId;
    const conversationId = readOptionalString(
        raw.conversationId,
        "Conversation id",
    );
    if (!conversationId.ok) return conversationId;
    return {
        ok: true,
        request: { runId: runId.value, conversationId: conversationId.value },
    };
};

const normalizeToolDefinition = (
    raw: unknown,
):
    | { ok: true; definition: AgentToolDefinition }
    | { ok: false; message: string } => {
    if (!isRecord(raw)) {
        return {
            ok: false,
            message: "Agent tool definition must be an object.",
        };
    }
    const name = readOptionalString(raw.name, "Agent tool name");
    if (!name.ok) return name;
    if (!name.value)
        return { ok: false, message: "Agent tool name is required." };
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(name.value)) {
        return {
            ok: false,
            message:
                "Agent tool name must use letters, numbers, underscores, or hyphens.",
        };
    }
    if (isReservedAgentToolName(name.value)) {
        return {
            ok: false,
            message: `Agent tool name "${name.value}" is reserved by Axon.`,
        };
    }
    const title = readOptionalString(raw.title, "Agent tool title");
    if (!title.ok) return title;
    if (!title.value)
        return { ok: false, message: "Agent tool title is required." };
    if (typeof raw.description !== "string" || raw.description.trim() === "") {
        return { ok: false, message: "Agent tool description is required." };
    }
    const parameters: AgentToolDefinition["parameters"] = {};
    if (raw.parameters !== undefined) {
        if (!isRecord(raw.parameters)) {
            return {
                ok: false,
                message: "Agent tool parameters must be an object.",
            };
        }
        for (const [key, value] of Object.entries(raw.parameters)) {
            if (!isRecord(value) || typeof value.description !== "string") {
                return {
                    ok: false,
                    message: `Agent tool parameter "${key}" is invalid.`,
                };
            }
            if (
                value.type !== "string" &&
                value.type !== "number" &&
                value.type !== "boolean"
            ) {
                return {
                    ok: false,
                    message: `Agent tool parameter "${key}" has an unsupported type.`,
                };
            }
            const enumValues = Array.isArray(value.enum)
                ? value.enum.filter(
                      (item): item is string => typeof item === "string",
                  )
                : undefined;
            parameters[key] = {
                type: value.type,
                description: value.description,
                enum: enumValues,
            };
        }
    }
    let required: string[] | undefined;
    if (raw.required !== undefined) {
        if (
            !Array.isArray(raw.required) ||
            raw.required.some((item) => typeof item !== "string")
        ) {
            return {
                ok: false,
                message: "Agent tool required fields are invalid.",
            };
        }
        required = raw.required as string[];
    }
    return {
        ok: true,
        definition: {
            name: name.value,
            title: title.value,
            description: raw.description.trim(),
            parameters,
            required,
            requiresApproval: raw.requiresApproval === true,
        },
    };
};

const normalizeHostResult = (raw: unknown): AgentApiHostResult => {
    if (!isRecord(raw) || typeof raw.ok !== "boolean") {
        return {
            ok: false,
            message: "The agent host returned an invalid result.",
        };
    }
    const message =
        typeof raw.message === "string"
            ? raw.message
            : raw.ok
              ? ""
              : "Agent operation failed.";
    const agent =
        isRecord(raw.agent) &&
        typeof raw.agent.id === "string" &&
        typeof raw.agent.title === "string"
            ? {
                  id: raw.agent.id,
                  title: raw.agent.title,
                  description:
                      typeof raw.agent.description === "string"
                          ? raw.agent.description
                          : undefined,
                  view:
                      typeof raw.agent.view === "string"
                          ? raw.agent.view
                          : undefined,
              }
            : undefined;
    const agents = Array.isArray(raw.agents)
        ? raw.agents.filter(
              (item): item is AgentInfo =>
                  isRecord(item) &&
                  typeof item.id === "string" &&
                  typeof item.title === "string",
          )
        : undefined;
    const conversation = normalizeConversationInfo(raw.conversation);
    const conversations = Array.isArray(raw.conversations)
        ? raw.conversations
              .map(normalizeConversationInfo)
              .filter(
                  (item): item is AgentConversationInfo => item !== undefined,
              )
        : undefined;
    return {
        ok: raw.ok,
        message,
        agent,
        agents,
        conversationId:
            typeof raw.conversationId === "string"
                ? raw.conversationId
                : undefined,
        runId: typeof raw.runId === "string" ? raw.runId : undefined,
        conversation: raw.conversation === null ? null : conversation,
        conversations,
    };
};

const normalizeConversationInfo = (
    raw: unknown,
): AgentConversationInfo | undefined => {
    if (!isRecord(raw)) return undefined;
    if (
        typeof raw.id !== "string" ||
        typeof raw.title !== "string" ||
        typeof raw.createdAt !== "number" ||
        typeof raw.updatedAt !== "number" ||
        typeof raw.pinned !== "boolean" ||
        typeof raw.active !== "boolean" ||
        typeof raw.messageCount !== "number"
    ) {
        return undefined;
    }
    return {
        id: raw.id,
        title: raw.title,
        createdAt: raw.createdAt,
        updatedAt: raw.updatedAt,
        pinned: raw.pinned,
        active: raw.active,
        messageCount: raw.messageCount,
    };
};

export const createAgentHost = (deps: AgentHostDependencies): AgentHost => {
    const runOwners = new Map<string, RunOwnership>();
    const conversationOwners = new Map<string, ConversationOwnership>();
    const lastRunByExtension = new Map<string, string>();
    const listeners = new Map<string, Set<(event: AgentEvent) => void>>();

    const bridge = createRendererRequestHost<
        AgentApiHostPayload,
        AgentApiHostResult
    >({
        timeoutMs: AGENT_REQUEST_TIMEOUT_MS,
        timeoutMessage: "The agent host did not respond in time.",
        unavailableMessage: "No renderer window is available for the agent.",
        createRequestId: randomUUID,
        createFailureResult: (message) => ({ ok: false, message }),
        normalizeResult: normalizeHostResult,
        send: (rendererId, requestId, payload) => {
            // The extension id travels with every request so the renderer can tag
            // extension-owned conversations and runs without another round trip.
            return deps.sendToRenderer(rendererId, {
                ...payload,
                requestId,
            } as AgentApiHostRequest);
        },
    });

    const recordOwnership = (
        extensionId: string,
        rendererId: number,
        result: { conversationId?: string; runId?: string },
    ) => {
        if (result.conversationId) {
            conversationOwners.set(result.conversationId, {
                extensionId,
                rendererId,
            });
        }
        if (result.runId) {
            // Run ownership is separate from conversation ownership because a run
            // can be cancelled only by the extension that started it.
            runOwners.set(result.runId, {
                extensionId,
                rendererId,
                conversationId: result.conversationId,
            });
            lastRunByExtension.set(extensionId, result.runId);
        }
    };

    const listAgents = async () => deps.listAgents();

    const open = async (
        extensionId: string,
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<AgentOpenResult> => {
        const normalized = normalizeOpenRequest(rawRequest);
        if (!normalized.ok) return normalized;
        if (rendererId === null) {
            return {
                ok: false,
                message: "No renderer window is available for the agent.",
            };
        }
        const result = await bridge.request(rendererId, {
            operation: "open",
            extensionId,
            request: normalized.request,
        } as AgentApiHostPayload & { extensionId: string });
        if (result.ok) {
            recordOwnership(extensionId, rendererId, result);
        }
        return {
            ok: result.ok,
            message: result.message,
            agent: result.agent,
            conversationId: result.conversationId,
            runId: result.runId,
        };
    };

    const sendMessage = async (
        extensionId: string,
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<AgentSendMessageResult> => {
        const normalized = normalizeSendRequest(rawRequest);
        if (!normalized.ok) return normalized;
        if (rendererId === null) {
            return {
                ok: false,
                message: "No renderer window is available for the agent.",
            };
        }
        const result = await bridge.request(rendererId, {
            operation: "sendMessage",
            extensionId,
            request: normalized.request,
        } as AgentApiHostPayload & { extensionId: string });
        if (result.ok) recordOwnership(extensionId, rendererId, result);
        return {
            ok: result.ok,
            message: result.message,
            conversationId: result.conversationId,
            runId: result.runId,
        };
    };

    const cancel = async (
        extensionId: string,
        rendererId: number | null,
        rawRequest: unknown,
    ): Promise<AgentActionResult> => {
        const normalized = normalizeCancelRequest(rawRequest);
        if (!normalized.ok) return normalized;
        const request = normalized.request;
        let targetRendererId = rendererId;
        if (request.runId) {
            const owner = runOwners.get(request.runId);
            if (!owner || owner.extensionId !== extensionId) {
                return {
                    ok: false,
                    message: `No agent run matches ${request.runId}.`,
                };
            }
            targetRendererId = owner.rendererId;
        } else if (request.conversationId) {
            const owner = conversationOwners.get(request.conversationId);
            if (!owner || owner.extensionId !== extensionId) {
                return {
                    ok: false,
                    message: `No agent conversation matches ${request.conversationId}.`,
                };
            }
            targetRendererId = owner.rendererId;
        } else {
            const latestRunId = lastRunByExtension.get(extensionId);
            if (!latestRunId) {
                return { ok: false, message: "No active agent run to cancel." };
            }
            const owner = runOwners.get(latestRunId);
            if (!owner) {
                return { ok: false, message: "No active agent run to cancel." };
            }
            targetRendererId = owner.rendererId;
            request.runId = latestRunId;
        }
        if (targetRendererId === null) {
            return {
                ok: false,
                message: "No renderer window is available for the agent.",
            };
        }
        const result = await bridge.request(targetRendererId, {
            operation: "cancel",
            extensionId,
            request,
        } as AgentApiHostPayload & { extensionId: string });
        if (result.ok && request.runId) {
            runOwners.delete(request.runId);
        }
        return { ok: result.ok, message: result.message };
    };

    const listConversations = async (
        extensionId: string,
        rendererId: number | null,
    ): Promise<AgentConversationInfo[]> => {
        if (rendererId === null) return [];
        const result = await bridge.request(rendererId, {
            operation: "listConversations",
            extensionId,
        } as AgentApiHostPayload & { extensionId: string });
        if (!result.ok || !result.conversations) return [];
        // The renderer returns workspace conversations. Filtering by host ownership
        // keeps one extension from discovering another extension's conversations.
        return result.conversations.filter(
            (conversation) =>
                conversationOwners.get(conversation.id)?.extensionId ===
                extensionId,
        );
    };

    const getActiveConversation = async (
        extensionId: string,
        rendererId: number | null,
    ): Promise<AgentConversationInfo | null> => {
        if (rendererId === null) return null;
        const result = await bridge.request(rendererId, {
            operation: "getActiveConversation",
            extensionId,
        } as AgentApiHostPayload & { extensionId: string });
        const active = result.ok ? (result.conversation ?? null) : null;
        if (!active) return null;
        return conversationOwners.get(active.id)?.extensionId === extensionId
            ? active
            : null;
    };

    const registerTool = (
        extensionId: string,
        rawDefinition: unknown,
        handler: AgentToolHandler,
    ): AgentDisposable => {
        const normalized = normalizeToolDefinition(rawDefinition);
        if (!normalized.ok) throw new Error(normalized.message);
        if (typeof handler !== "function") {
            throw new Error("Agent tool handler must be a function.");
        }
        return registerAgentTool(extensionId, normalized.definition, handler);
    };

    const onEvent = (
        extensionId: string,
        listener: (event: AgentEvent) => void,
    ): AgentDisposable => {
        if (typeof listener !== "function") {
            throw new Error("Agent event listener must be a function.");
        }
        let extensionListeners = listeners.get(extensionId);
        if (!extensionListeners) {
            extensionListeners = new Set();
            listeners.set(extensionId, extensionListeners);
        }
        extensionListeners.add(listener);
        return {
            dispose: () => {
                const current = listeners.get(extensionId);
                if (!current) return;
                current.delete(listener);
                if (current.size === 0) listeners.delete(extensionId);
            },
        };
    };

    const handleEvent = (rendererId: number, payload: unknown) => {
        if (!isRecord(payload) || typeof payload.extensionId !== "string")
            return;
        const event = payload.event;
        if (
            !isRecord(event) ||
            typeof event.runId !== "string" ||
            typeof event.type !== "string"
        ) {
            return;
        }
        const owner = runOwners.get(event.runId);
        if (
            !owner ||
            owner.extensionId !== payload.extensionId ||
            owner.rendererId !== rendererId
        ) {
            return;
        }
        const typedEvent = event as unknown as AgentEvent;
        for (const listener of listeners.get(payload.extensionId) ?? []) {
            listener(typedEvent);
        }
        if (
            typedEvent.type === "run-finished" ||
            typedEvent.type === "run-cancelled" ||
            typedEvent.type === "error"
        ) {
            // Terminal events release the run ownership so late renderer events
            // cannot deliver to an extension after the run has ended.
            runOwners.delete(typedEvent.runId);
            if (
                lastRunByExtension.get(payload.extensionId) === typedEvent.runId
            ) {
                lastRunByExtension.delete(payload.extensionId);
            }
        }
    };

    return {
        listAgents,
        open,
        sendMessage,
        cancel,
        listConversations,
        getActiveConversation,
        registerTool,
        onEvent,
        handleResult: (rendererId, payload) => {
            bridge.handleResult(rendererId, payload);
        },
        handleEvent,
        releaseExtension: (extensionId) => {
            releaseAgentTools(extensionId);
            listeners.delete(extensionId);
            lastRunByExtension.delete(extensionId);
            for (const [runId, owner] of runOwners) {
                if (owner.extensionId === extensionId) runOwners.delete(runId);
            }
            for (const [conversationId, owner] of conversationOwners) {
                if (owner.extensionId === extensionId)
                    conversationOwners.delete(conversationId);
            }
        },
    };
};

let configuredAgentHost: AgentHost | null = null;

export const configureAgentHost = (host: AgentHost | null) => {
    configuredAgentHost = host;
};

export const getAgentHost = () => configuredAgentHost;
