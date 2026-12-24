/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import type {
    AgentDisposable,
    AgentToolDefinition,
    AgentToolHandler,
    AgentToolResult,
} from "@axon/agent-api";
import type { AiToolDefinition } from "../../../shared/ai/ai";
import { AI_EDITOR_TOOL_SPECS } from "../../../shared/ai/editorTools";
import { PLANNING_TOOL_NAMES } from "../../../shared/ai/planningTools";
import { AI_UI_TOOL_SPECS } from "../../../shared/ai/uiTools";

interface RegisteredAgentTool {
    extensionId: string;
    definition: AgentToolDefinition;
    handler: AgentToolHandler;
}

const tools = new Map<string, RegisteredAgentTool>();
const reservedToolNames = new Set([
    ...AI_UI_TOOL_SPECS.map((spec) => spec.name),
    ...AI_EDITOR_TOOL_SPECS.map((spec) => spec.name),
    ...PLANNING_TOOL_NAMES,
]);

export const isReservedAgentToolName = (name: string) =>
    reservedToolNames.has(name);

export const registerAgentTool = (
    extensionId: string,
    definition: AgentToolDefinition,
    handler: AgentToolHandler,
): AgentDisposable => {
    const existing = tools.get(definition.name);
    if (existing && existing.extensionId !== extensionId) {
        throw new Error(
            `Agent tool "${definition.name}" is already registered by another extension.`,
        );
    }
    // The map key is the model-facing tool name, so one registry entry replaces
    // a same-extension re-registration and disposal only removes that entry.
    tools.set(definition.name, { extensionId, definition, handler });
    return {
        dispose: () => {
            const current = tools.get(definition.name);
            if (current?.extensionId === extensionId) {
                tools.delete(definition.name);
            }
        },
    };
};

export const listAgentToolDefinitions = (): AiToolDefinition[] => {
    return Array.from(tools.values()).map(({ definition }) => ({
        type: "function",
        function: {
            name: definition.name,
            description: definition.description,
            parameters: {
                type: "object",
                properties: definition.parameters ?? {},
                required: definition.required ?? [],
            },
        },
    }));
};

export const hasAgentTool = (name: string) => tools.has(name);

export const getAgentToolDefinition = (name: string) =>
    tools.get(name)?.definition ?? null;

export const runAgentTool = async (
    name: string,
    callId: string,
    args: Record<string, unknown>,
): Promise<AgentToolResult> => {
    const registration = tools.get(name);
    if (!registration) {
        return {
            ok: false,
            message: `Agent tool "${name}" is not registered.`,
        };
    }
    try {
        const result = await registration.handler({
            callId,
            toolName: name,
            arguments: args,
        });
        if (!result || typeof result.ok !== "boolean") {
            return {
                ok: false,
                message: `Agent tool "${name}" returned an invalid result.`,
            };
        }
        return {
            ok: result.ok,
            message:
                typeof result.message === "string" ? result.message : undefined,
            result:
                typeof result.result === "string" ? result.result : undefined,
        };
    } catch (error) {
        return {
            ok: false,
            message:
                error instanceof Error
                    ? error.message
                    : `Agent tool "${name}" failed.`,
        };
    }
};

export const releaseAgentTools = (extensionId: string) => {
    for (const [name, registration] of tools) {
        if (registration.extensionId === extensionId) {
            tools.delete(name);
        }
    }
};
