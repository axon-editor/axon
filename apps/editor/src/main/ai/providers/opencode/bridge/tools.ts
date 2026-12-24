/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    type AiChatStreamEvent,
    type AiModelToolCall,
    type AiToolDefinition,
} from "../../../../../shared/ai/ai";
import {
    AI_EDITOR_TOOL_SPECS,
    aiEditorToolDefinition,
} from "../../../../../shared/ai/editorTools";
import { planningToolDefinitions } from "../../../../../shared/ai/planningTools";
import {
    AI_UI_TOOL_SPECS,
    aiUiToolDefinition,
} from "../../../../../shared/ai/uiTools";
import { type EditorDiagnostic } from "../../../../../shared/editor/language/diagnostics/diagnostics";
import { type AgentCommandController } from "../../../agent/agentCommandController";
import { executeToolCall } from "../../../agent/agentLoop";
import { type AgentPlanningAccess } from "../../../agent/planningAccess";
import { listAgentToolDefinitions } from "../../../../agent/tools/registry";

// OpenCode owns its own server loop, so Axon tools cross over through an MCP
// server configured on the managed child. The bridge reuses the same executor
// and UI approval cards as the Axon loop so planning, UI, and editor tools
// behave identically on both backends.
export interface OpenCodeMcpTool {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
}

export interface OpenCodeMcpToolDeps {
    core: { axonCorePort: string; axonCoreToken: string };
    folderPath: string;
    diagnostics: EditorDiagnostic[];
    planning?: AgentPlanningAccess;
    writeTextFile?: (filePath: string, content: string) => Promise<string>;
    createDirectory?: (directoryPath: string) => Promise<string>;
    commandController?: AgentCommandController;
}

export interface OpenCodeMcpToolContext extends OpenCodeMcpToolDeps {
    requestId: string;
    signal: AbortSignal;
    send: (event: AiChatStreamEvent) => void;
}

function toMcpTool(definition: AiToolDefinition): OpenCodeMcpTool {
    return {
        name: definition.function.name,
        description: definition.function.description,
        inputSchema: definition.function.parameters,
    };
}

// The catalog intentionally leaves filesystem and shell tools to OpenCode's
// own native tools. Axon adds the capabilities OpenCode cannot know about:
// Planning, Axon UI actions, and editor diagnostics.
export function listOpenCodeMcpTools(): OpenCodeMcpTool[] {
    const definitions: AiToolDefinition[] = [
        ...planningToolDefinitions(),
        ...AI_UI_TOOL_SPECS.map(aiUiToolDefinition),
        ...AI_EDITOR_TOOL_SPECS.map(aiEditorToolDefinition),
        ...listAgentToolDefinitions(),
    ];
    return definitions.map(toMcpTool);
}

export async function callOpenCodeMcpTool(input: {
    name: string;
    args: Record<string, unknown>;
    context: OpenCodeMcpToolContext;
}): Promise<{ text: string; isError: boolean }> {
    const call: AiModelToolCall = {
        function: {
            name: input.name,
            arguments: input.args,
        },
    };
    try {
        const text = await executeToolCall({
            call,
            core: input.context.core,
            folderPath: input.context.folderPath,
            diagnostics: input.context.diagnostics,
            requestId: input.context.requestId,
            send: input.context.send,
            signal: input.context.signal,
            // No OpenCode workspace tool names are in this set: those calls stay
            // on OpenCode's native tools instead of round-tripping through Axon.
            workspaceTools: new Set<string>(),
            writeTextFile: input.context.writeTextFile,
            createDirectory: input.context.createDirectory,
            commandController: input.context.commandController,
            planning: input.context.planning,
        });
        return { text, isError: false };
    } catch (error) {
        return {
            text: error instanceof Error ? error.message : "Axon tool failed.",
            isError: true,
        };
    }
}
