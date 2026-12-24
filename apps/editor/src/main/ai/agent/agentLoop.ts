/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomUUID } from "crypto";
import {
    type AiChatRequest,
    type AiChatStreamEvent,
    type AiModelToolCall,
    type AiToolCall,
    type AiUiToolResult,
} from "../../../shared/ai/ai";
import {
    AI_UI_TOOL_SPECS,
    aiUiToolDefinition,
    aiUiToolSpec,
} from "../../../shared/ai/uiTools";
import {
    aiEditorToolDefinitions,
    aiEditorToolSpec,
    runEditorTool,
} from "../../../shared/ai/editorTools";
import { type EditorDiagnostic } from "../../../shared/editor/language/diagnostics/diagnostics";
import { getToolDefinitions, runTool, streamPlanTurn } from "./coreClient";
import { cancelCoreAiStream, startCoreAiStream } from "../streaming/coreStream";
import { proposeUiTool, rejectUiToolsForRequest } from "./uiToolBridge";
import {
    resolveAgentDirectoryPath,
    resolveAgentWritePath,
} from "./agentToolPaths";
import {
    type AgentCommandController,
    type PreparedAgentCommand,
} from "./agentCommandController";
import { type AgentPlanningAccess } from "./planningAccess";
import {
    isPlanningBoardToolName,
    isPlanningToolName,
    planningToolDefinitions,
    planningToolSpec,
    PLANNING_WRITE_TOOL_NAMES,
    type PlanningToolName,
} from "../../../shared/ai/planningTools";
import { type SavePlanningDocumentInput } from "../../../shared/planning/planning";
import { runBoardTool } from "./planning/board/runBoardTool";
import {
    getAgentToolDefinition,
    hasAgentTool,
    listAgentToolDefinitions,
    runAgentTool,
} from "../../agent/tools/registry";

// Local models often need several search and read rounds before they can answer
// a project question. Four rounds stopped the agent mid-investigation and made
// it ask the user to explore folders, so the ceiling now fits a full chain while
// still bounding a runaway tool loop.
const MAX_TOOL_ROUNDS = 12;

// search_project is the previous name for grep. It is no longer advertised in
// the definitions, but a conversation persisted before the rename may still
// contain a tool call for it, so the executor keeps accepting the old name.
const LEGACY_WORKSPACE_TOOLS = ["search_project"];

const WRITE_FILE_TOOL = "write_file";
const CREATE_DIRECTORY_TOOL = "create_directory";
const RUN_COMMAND_TOOL = "run_command";

// The tool card shows a preview of what the agent saw, but the model still gets
// the full output. Truncating here keeps large file reads and problem lists from
// bloating the IPC payload without cutting the data the answer depends on.
const TOOL_PREVIEW_LIMIT = 2000;

function toolPreview(result: string) {
    if (result.length <= TOOL_PREVIEW_LIMIT) return result;
    return `${result.slice(0, TOOL_PREVIEW_LIMIT)}\n\n[truncated ${result.length - TOOL_PREVIEW_LIMIT} chars]`;
}

// Build output usually ends with the failing test or compiler error, so the
// command card keeps the tail while the model still receives the full capped
// output. This is also what gets persisted with the conversation.
function toolTailPreview(result: string) {
    if (result.length <= TOOL_PREVIEW_LIMIT) return result;
    return `[truncated ${result.length - TOOL_PREVIEW_LIMIT} chars]\n${result.slice(-TOOL_PREVIEW_LIMIT)}`;
}

interface CoreEndpoint {
    axonCorePort: string;
    axonCoreToken: string;
}

type AgentTextWriter = (filePath: string, content: string) => Promise<string>;
type AgentDirectoryCreator = (directoryPath: string) => Promise<string>;

// The loop is fire-and-forget from the IPC handler's point of view, so the run
// map keeps the abort controller reachable by request id for cancellation.
const runs = new Map<string, AbortController>();

export function cancelAgentRun(requestId: string): boolean {
    rejectUiToolsForRequest(requestId);
    const cancelledStream = cancelCoreAiStream(requestId);
    const controller = runs.get(requestId);
    if (!controller) return cancelledStream;
    controller.abort();
    runs.delete(requestId);
    return true;
}

function parseArguments(
    value: AiModelToolCall["function"]["arguments"] | undefined,
): Record<string, unknown> {
    if (!value) return {};
    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value) as unknown;
            return parsed && typeof parsed === "object"
                ? (parsed as Record<string, unknown>)
                : {};
        } catch {
            return {};
        }
    }
    return value;
}

function uiResultText(
    result: {
        ok: boolean;
        rejected?: boolean;
        message?: string;
        result?: string;
    },
    name: string,
) {
    if (name === RUN_COMMAND_TOOL) {
        if (result.rejected) return "The user declined to run the command.";
        return result.result ?? result.message ?? "Command finished.";
    }
    if (result.ok) {
        return `Executed ${name}.${result.message ? ` ${result.message}` : ""}`;
    }
    if (result.rejected) {
        return `The user declined to run ${name}.`;
    }
    return `Running ${name} failed: ${result.message ?? "unknown error"}`;
}

// The renderer orders status lines, tool cards, and text by the sequence they
// arrive in, so a tool's start and finish need their own status events. Waiting
// until the next planning round made the UI look like the tool ran before the
// agent had even started it.
function toolStartStatus(title: string, waitsForUser: boolean) {
    return waitsForUser
        ? `Waiting for you to run ${title}...`
        : `Running ${title}...`;
}

function toolFinishStatus(
    title: string,
    result: { ok: boolean; rejected?: boolean },
) {
    if (result.rejected) return `Skipped ${title}.`;
    return result.ok ? `Finished ${title}.` : `${title} failed.`;
}

function commandFinishStatus(result: { ok: boolean; rejected?: boolean }) {
    if (result.rejected) return "Skipped command.";
    return result.ok ? "Command finished." : "Command failed.";
}

export function runAgentLoop(input: {
    axonCorePort: string;
    axonCoreToken: string;
    request: AiChatRequest;
    send: (event: AiChatStreamEvent) => void;
    writeTextFile?: AgentTextWriter;
    createDirectory?: AgentDirectoryCreator;
    commandController?: AgentCommandController;
    planning?: AgentPlanningAccess;
}): { requestId: string } {
    const requestId = randomUUID();
    const controller = new AbortController();
    runs.set(requestId, controller);

    void runLoop({
        requestId,
        core: {
            axonCorePort: input.axonCorePort,
            axonCoreToken: input.axonCoreToken,
        },
        request: input.request,
        send: input.send,
        signal: controller.signal,
        writeTextFile: input.writeTextFile,
        createDirectory: input.createDirectory,
        commandController: input.commandController,
        planning: input.planning,
    }).finally(() => {
        runs.delete(requestId);
    });

    return { requestId };
}

async function runLoop(input: {
    requestId: string;
    core: CoreEndpoint;
    request: AiChatRequest;
    send: (event: AiChatStreamEvent) => void;
    signal: AbortSignal;
    writeTextFile?: AgentTextWriter;
    createDirectory?: AgentDirectoryCreator;
    commandController?: AgentCommandController;
    planning?: AgentPlanningAccess;
}) {
    const {
        requestId,
        core,
        request,
        send,
        signal,
        writeTextFile,
        createDirectory,
        commandController,
        planning,
    } = input;
    try {
        const coreDefinitions = await getToolDefinitions(core, signal).catch(
            () => [],
        );
        const workspaceTools = new Set([
            ...coreDefinitions.map((definition) => definition.function.name),
            ...LEGACY_WORKSPACE_TOOLS,
        ]);
        const tools = [
            ...coreDefinitions,
            ...AI_UI_TOOL_SPECS.map(aiUiToolDefinition),
            ...aiEditorToolDefinitions(),
            ...(planning ? planningToolDefinitions() : []),
            ...listAgentToolDefinitions(),
        ];

        let messages = request.messages ? [...request.messages] : [];
        let reachedToolLimit = true;
        let finalContent = "";

        for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
            if (round === 0) {
                send({ requestId, type: "status", status: "Thinking..." });
            }

            const turn = await streamPlanTurn(
                core,
                { ...request, messages, tools },
                signal,
                (thought) => {
                    send({ requestId, type: "thought", thought });
                },
            );
            messages = turn.messages;

            const toolCalls = turn.message.tool_calls ?? [];
            const content = turn.message.content ?? "";

            if (toolCalls.length === 0) {
                reachedToolLimit = false;
                finalContent = content;
                break;
            }

            // The streamed thinking already opened the collapsible block. The visible
            // plan is sent after the turn so it lands in the same block above the tool
            // card instead of becoming a second block about the same decision.
            if (content.trim()) {
                send({ requestId, type: "thought", thought: content });
            }

            messages.push({
                role: "assistant",
                content,
                tool_calls: toolCalls,
            });

            for (const call of toolCalls) {
                messages.push({
                    role: "tool",
                    content: await executeToolCall({
                        call,
                        core,
                        folderPath: request.folderPath,
                        diagnostics: request.diagnostics,
                        requestId,
                        send,
                        signal,
                        workspaceTools,
                        writeTextFile,
                        createDirectory,
                        commandController,
                        planning,
                    }),
                });
            }

            send({
                requestId,
                type: "status",
                status: "Reviewing tool results...",
            });
        }

        // The planning turn already produced the final answer. Re-running the same
        // conversation through /ai/chat/stream made every prompt wait for the model
        // twice, and the second wait was the one users saw before the first token.
        if (finalContent.trim()) {
            send({ requestId, type: "delta", delta: finalContent });
            send({ requestId, type: "done", done: true });
            return;
        }

        if (reachedToolLimit) {
            messages.push({
                role: "tool",
                content:
                    "Tool limit reached. Answer with the information already gathered.",
            });
        }

        await startCoreAiStream({
            axonCorePort: core.axonCorePort,
            axonCoreToken: core.axonCoreToken,
            requestId,
            request: { ...request, messages, tools: undefined },
            send,
        });
    } catch (err) {
        const cancelled =
            signal.aborted ||
            (err instanceof Error && err.name === "AbortError");
        send({
            requestId,
            type: cancelled ? "cancelled" : "error",
            error: cancelled
                ? "Request cancelled."
                : err instanceof Error
                  ? err.message
                  : "Axon Agent stream failed.",
        });
    }
}

async function runApprovedWrite(input: {
    callId: string;
    args: Record<string, unknown>;
    folderPath: string | null;
    writeTextFile?: AgentTextWriter;
}): Promise<AiUiToolResult> {
    const rawPath = typeof input.args.path === "string" ? input.args.path : "";
    const content = input.args.content;
    if (!rawPath.trim()) {
        return {
            callId: input.callId,
            ok: false,
            message: "No file path was provided.",
        };
    }
    if (typeof content !== "string") {
        return {
            callId: input.callId,
            ok: false,
            message: "No file content was provided.",
        };
    }
    if (!input.folderPath) {
        return {
            callId: input.callId,
            ok: false,
            message: "No workspace is open, so this file cannot be written.",
        };
    }
    if (!input.writeTextFile) {
        return {
            callId: input.callId,
            ok: false,
            message: "File writes are not available in this window.",
        };
    }

    try {
        const filePath = resolveAgentWritePath(input.folderPath, rawPath);
        const writtenPath = await input.writeTextFile(filePath, content);
        return {
            callId: input.callId,
            ok: true,
            message: writtenPath,
            result: writtenPath,
        };
    } catch (error) {
        return {
            callId: input.callId,
            ok: false,
            message: error instanceof Error ? error.message : "unknown error",
        };
    }
}

async function runApprovedCreateDirectory(input: {
    callId: string;
    args: Record<string, unknown>;
    folderPath: string | null;
    createDirectory?: AgentDirectoryCreator;
}): Promise<AiUiToolResult> {
    const rawPath = typeof input.args.path === "string" ? input.args.path : "";
    if (!rawPath.trim()) {
        return {
            callId: input.callId,
            ok: false,
            message: "No folder path was provided.",
        };
    }
    if (!input.folderPath) {
        return {
            callId: input.callId,
            ok: false,
            message: "No workspace is open, so this folder cannot be created.",
        };
    }
    if (!input.createDirectory) {
        return {
            callId: input.callId,
            ok: false,
            message: "Folder creation is not available in this window.",
        };
    }

    try {
        const directoryPath = resolveAgentDirectoryPath(
            input.folderPath,
            rawPath,
        );
        const createdPath = await input.createDirectory(directoryPath);
        return {
            callId: input.callId,
            ok: true,
            message: createdPath,
            result: createdPath,
        };
    } catch (error) {
        return {
            callId: input.callId,
            ok: false,
            message: error instanceof Error ? error.message : "unknown error",
        };
    }
}

async function runCommandTool(input: {
    callId: string;
    args: Record<string, unknown>;
    folderPath: string | null;
    requestId: string;
    tool: AiToolCall;
    send: (event: AiChatStreamEvent) => void;
    signal: AbortSignal;
    commandController?: AgentCommandController;
}): Promise<AiUiToolResult> {
    const {
        callId,
        args,
        folderPath,
        requestId,
        tool,
        send,
        signal,
        commandController,
    } = input;
    if (!folderPath) {
        return {
            callId,
            ok: false,
            message: "No workspace is open, so this command cannot run.",
        };
    }
    if (!commandController) {
        return {
            callId,
            ok: false,
            message: "Shell commands are not available in this window.",
        };
    }

    const command = typeof args.command === "string" ? args.command : "";
    const description =
        typeof args.description === "string" ? args.description.trim() : "";
    if (!description) {
        return {
            callId,
            ok: false,
            message: "No command description was provided.",
        };
    }

    const cwd = typeof args.cwd === "string" ? args.cwd : undefined;
    let prepared: PreparedAgentCommand;
    try {
        prepared = await commandController.prepare({ command, cwd });
    } catch (error) {
        return {
            callId,
            ok: false,
            message: error instanceof Error ? error.message : "unknown error",
        };
    }

    const needsApproval =
        commandController.mode === "ask" ||
        (commandController.mode === "allowlist" &&
            !commandController.isAllowed(prepared));

    if (needsApproval) {
        send({
            requestId,
            type: "status",
            status: "Waiting for command approval...",
        });
        const approval = await proposeUiTool(requestId, tool, send);
        if (!approval.ok || approval.rejected) return approval;
        if (approval.allowForSession) commandController.allow(prepared);
    } else {
        // Auto and allowlist runs skip the prompt but still need the card. Sending
        // the proposal first keeps the renderer's append path as the only place
        // that creates a tool card, then the started event moves it to running.
        send({ requestId, type: "tool-proposed", tool });
        send({ requestId, type: "tool-started", tool });
        send({ requestId, type: "status", status: "Running command..." });
    }

    const result = await commandController.run(prepared, signal);
    return {
        callId,
        ok: result.ok,
        message: result.message,
        result: result.result,
    };
}

function planningResultText(name: PlanningToolName, result: AiUiToolResult) {
    if (result.rejected) return `The user declined ${name}.`;
    if (!result.ok)
        return `${name} failed: ${result.message ?? "unknown error"}`;
    return result.result ?? result.message ?? `${name} completed.`;
}

function planningInput(args: Record<string, unknown>) {
    return {
        kind: typeof args.kind === "string" ? args.kind : "",
        title: typeof args.title === "string" ? args.title : "",
        content: typeof args.content === "string" ? args.content : "",
        id: typeof args.id === "string" ? args.id : undefined,
    };
}

async function runPlanningTool(input: {
    name: PlanningToolName;
    args: Record<string, unknown>;
    callId: string;
    tool: AiToolCall;
    requestId: string;
    send: (event: AiChatStreamEvent) => void;
    signal: AbortSignal;
    planning?: AgentPlanningAccess;
}): Promise<AiUiToolResult> {
    const { name, args, callId, tool, requestId, send, signal, planning } =
        input;
    if (!planning) {
        return {
            callId,
            ok: false,
            message: "Planning tools are disabled in settings.",
        };
    }

    if (PLANNING_WRITE_TOOL_NAMES.has(name) && planning.confirmWrites) {
        send({
            requestId,
            type: "status",
            status: `Waiting for ${planningToolSpec(name)?.title ?? name} approval...`,
        });
        const approval = await proposeUiTool(requestId, tool, send);
        if (!approval.ok || approval.rejected) return approval;
    } else {
        send({ requestId, type: "tool-proposed", tool });
        send({ requestId, type: "tool-started", tool });
    }

    if (signal.aborted)
        return { callId, ok: false, message: "Request cancelled." };

    try {
        if (isPlanningBoardToolName(name)) {
            return runBoardTool({ name, args, callId, planning });
        }

        if (name === "planning_list") {
            return {
                callId,
                ok: true,
                result: JSON.stringify(planning.list()),
            };
        }

        if (name === "planning_read") {
            const id = typeof args.id === "string" ? args.id : "";
            const document = planning.list().find((item) => item.id === id);
            return document
                ? { callId, ok: true, result: JSON.stringify(document) }
                : {
                      callId,
                      ok: false,
                      message: "Planning document not found.",
                  };
        }

        if (name === "planning_search") {
            const query =
                typeof args.query === "string"
                    ? args.query.trim().toLowerCase()
                    : "";
            if (!query)
                return {
                    callId,
                    ok: false,
                    message: "A search query is required.",
                };
            const documents = planning
                .list()
                .filter((document) =>
                    `${document.title}\n${document.content}`
                        .toLowerCase()
                        .includes(query),
                );
            return { callId, ok: true, result: JSON.stringify(documents) };
        }

        if (name === "planning_delete") {
            const id = typeof args.id === "string" ? args.id : "";
            if (!id)
                return {
                    callId,
                    ok: false,
                    message: "A planning document id is required.",
                };
            const deleted = planning.delete(id);
            return deleted
                ? {
                      callId,
                      ok: true,
                      result: id,
                      message: "Planning document deleted.",
                  }
                : {
                      callId,
                      ok: false,
                      message: "Planning document not found.",
                  };
        }

        const input = planningInput(args);
        if (!input.kind || !input.title || typeof args.content !== "string") {
            return {
                callId,
                ok: false,
                message: "Planning kind, title, and content are required.",
            };
        }
        const document = planning.save({
            id: name === "planning_update" ? input.id : undefined,
            kind: input.kind as SavePlanningDocumentInput["kind"],
            title: input.title,
            content: input.content,
        });
        return { callId, ok: true, result: JSON.stringify(document) };
    } catch (error) {
        return {
            callId,
            ok: false,
            message: error instanceof Error ? error.message : "unknown error",
        };
    }
}

export async function executeToolCall(input: {
    call: AiModelToolCall;
    core: CoreEndpoint;
    folderPath: string | null;
    diagnostics: EditorDiagnostic[];
    requestId: string;
    send: (event: AiChatStreamEvent) => void;
    signal: AbortSignal;
    workspaceTools: Set<string>;
    writeTextFile?: AgentTextWriter;
    createDirectory?: AgentDirectoryCreator;
    commandController?: AgentCommandController;
    planning?: AgentPlanningAccess;
}): Promise<string> {
    const {
        call,
        core,
        folderPath,
        diagnostics,
        requestId,
        send,
        signal,
        workspaceTools,
        writeTextFile,
        createDirectory,
        commandController,
        planning,
    } = input;
    const name = call.function.name;
    const args = parseArguments(call.function.arguments);
    const id = randomUUID();
    const spec = aiUiToolSpec(name);

    if (isPlanningToolName(name)) {
        const toolSpec = planningToolSpec(name);
        const tool: AiToolCall = {
            id,
            name,
            kind: "ui",
            title: toolSpec?.title ?? name,
            arguments: args,
        };
        send({
            requestId,
            type: "status",
            status: toolStartStatus(
                tool.title,
                PLANNING_WRITE_TOOL_NAMES.has(name) &&
                    Boolean(planning?.confirmWrites),
            ),
        });
        const result = await runPlanningTool({
            name,
            args,
            callId: id,
            tool,
            requestId,
            send,
            signal,
            planning,
        });
        send({ requestId, type: "tool-result", tool, toolResult: result });
        send({
            requestId,
            type: "status",
            status: toolFinishStatus(tool.title, result),
        });
        return planningResultText(name, result);
    }

    if (spec) {
        const tool: AiToolCall = {
            id,
            name,
            kind: "ui",
            title: spec.title,
            arguments: args,
        };

        if (name === RUN_COMMAND_TOOL) {
            const finalResult = await runCommandTool({
                callId: id,
                args,
                folderPath,
                requestId,
                tool,
                send,
                signal,
                commandController,
            });
            send({
                requestId,
                type: "tool-result",
                tool,
                toolResult: finalResult.result
                    ? {
                          ...finalResult,
                          result: toolTailPreview(finalResult.result),
                      }
                    : finalResult,
            });
            send({
                requestId,
                type: "status",
                status: commandFinishStatus(finalResult),
            });
            return uiResultText(finalResult, name);
        }

        send({
            requestId,
            type: "status",
            status: toolStartStatus(spec.title, true),
        });
        const result = await proposeUiTool(requestId, tool, send);
        let finalResult = result;
        if (result.ok && !result.rejected) {
            if (name === WRITE_FILE_TOOL) {
                finalResult = await runApprovedWrite({
                    callId: id,
                    args,
                    folderPath,
                    writeTextFile,
                });
            } else if (name === CREATE_DIRECTORY_TOOL) {
                finalResult = await runApprovedCreateDirectory({
                    callId: id,
                    args,
                    folderPath,
                    createDirectory,
                });
            }
        }
        send({
            requestId,
            type: "tool-result",
            tool,
            toolResult: finalResult,
        });
        send({
            requestId,
            type: "status",
            status: toolFinishStatus(spec.title, finalResult),
        });
        return uiResultText(finalResult, name);
    }

    const editorSpec = aiEditorToolSpec(name);
    if (editorSpec) {
        const tool: AiToolCall = {
            id,
            name,
            kind: "editor",
            title: editorSpec.title,
            arguments: args,
        };
        send({
            requestId,
            type: "status",
            status: toolStartStatus(editorSpec.title, false),
        });
        send({ requestId, type: "tool-started", tool });
        const result = runEditorTool(name, args, diagnostics);
        send({
            requestId,
            type: "tool-result",
            tool,
            toolResult: { callId: id, ok: true, result: toolPreview(result) },
        });
        send({
            requestId,
            type: "status",
            status: toolFinishStatus(editorSpec.title, { ok: true }),
        });
        return result;
    }

    if (hasAgentTool(name)) {
        const definition = getAgentToolDefinition(name);
        const tool: AiToolCall = {
            id,
            name,
            kind: "ui",
            title: definition?.title ?? name,
            arguments: args,
        };
        // Extension tools are host-routed like UI tools. The host emits proposal
        // and start events so the chat timeline still shows one tool card, then
        // runs the handler through the extension host boundary.
        send({
            requestId,
            type: "status",
            status: toolStartStatus(tool.title, false),
        });
        send({ requestId, type: "tool-proposed", tool });
        send({ requestId, type: "tool-started", tool });
        const result = await runAgentTool(name, id, args);
        const uiResult: AiUiToolResult = {
            callId: id,
            ok: result.ok,
            message: result.message,
            result: result.result ? toolPreview(result.result) : undefined,
        };
        send({ requestId, type: "tool-result", tool, toolResult: uiResult });
        send({
            requestId,
            type: "status",
            status: toolFinishStatus(tool.title, uiResult),
        });
        if (result.ok)
            return result.result ?? result.message ?? `Executed ${name}.`;
        return `Running ${name} failed: ${result.message ?? "unknown error"}`;
    }

    if (!workspaceTools.has(name) || !folderPath) {
        send({
            requestId,
            type: "status",
            status: `Skipped ${name}: tool is not available.`,
        });
        return `Tool ${name} is not available.`;
    }

    const tool: AiToolCall = {
        id,
        name,
        kind: "workspace",
        title: name,
        arguments: args,
    };
    send({
        requestId,
        type: "status",
        status: toolStartStatus(name, false),
    });
    send({ requestId, type: "tool-started", tool });
    try {
        const result = await runTool(
            core,
            { folderPath, name, arguments: args },
            signal,
        );
        send({
            requestId,
            type: "tool-result",
            tool,
            toolResult: { callId: id, ok: true, result: toolPreview(result) },
        });
        send({
            requestId,
            type: "status",
            status: toolFinishStatus(name, { ok: true }),
        });
        return result;
    } catch (err) {
        const message = err instanceof Error ? err.message : "unknown error";
        send({
            requestId,
            type: "tool-result",
            tool,
            toolResult: { callId: id, ok: false, message },
        });
        send({
            requestId,
            type: "status",
            status: toolFinishStatus(name, { ok: false }),
        });
        return `Running ${name} failed: ${message}`;
    }
}
