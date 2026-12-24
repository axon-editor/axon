/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import {
    HIDDEN_AGENT_TOOL_NAMES,
    type AiChatStreamEvent,
} from "../../../../../shared/ai/ai";
import { aiEditorToolSpec } from "../../../../../shared/ai/editorTools";
import { isPlanningToolName } from "../../../../../shared/ai/planningTools";
import { aiUiToolSpec } from "../../../../../shared/ai/uiTools";
import {
    type OpenCodeEvent,
    type OpenCodeFormField,
    type OpenCodeFormInfo,
    type OpenCodePermissionRequest,
    type OpenCodeQuestionPrompt,
    type OpenCodeQuestionRequest,
} from "../client/types";
import {
    createToolCall,
    permissionArguments,
    toolResultText,
} from "./toolCall";
import { openCodeErrorMessage } from "./errors/errorMessage";
import { type SubagentSessionTracker } from "./subagent/types";
import { applyOpenCodeUsageEvent } from "./usage/state/applyUsageEvent";
import { type OpenCodeUsageState } from "./usage/state/types";

export interface OpenCodeEventContext {
    requestId: string;
    sessionID: string;
    send: (event: AiChatStreamEvent) => void;
    toolInputs: Map<string, Record<string, unknown>>;
    toolNames: Map<string, string>;
    subagentSessions: SubagentSessionTracker;
    usage: OpenCodeUsageState;
    refreshContext: () => void;
    onDone: () => void;
    onExecutionStarted: () => void;
    onExecutionSucceeded: () => void;
    onPermission: (
        permission: OpenCodePermissionRequest,
        toolID: string,
    ) => void;
    onQuestion: (question: OpenCodeQuestionRequest) => void;
}

// V2 sends session.status as an object with a type field, while older servers
// sent the same value as a bare string. Reading both keeps the activity line
// from silently ignoring busy and retry transitions.
const AXON_MCP_TOOL_PREFIX = "mcp__axon__";

// MCP tools exposed by Axon's local bridge already emit the same Axon tool
// cards as the native agent loop. OpenCode also reports the raw MCP call on
// its own event stream, so dropping that lifecycle avoids a second duplicate
// card with an internal mcp__axon__ tool name.
function isAxonBridgeToolName(name: string) {
    const bareName = name.startsWith(AXON_MCP_TOOL_PREFIX)
        ? name.slice(AXON_MCP_TOOL_PREFIX.length)
        : name.startsWith("mcp__axon_")
          ? name.slice("mcp__axon_".length)
          : name;
    return Boolean(
        isPlanningToolName(bareName) ||
            aiUiToolSpec(bareName) ||
            aiEditorToolSpec(bareName),
    );
}

const statusKind = (status: unknown): string | undefined => {
    if (typeof status === "string") return status;
    if (status && typeof status === "object" && "type" in status) {
        const type = (status as { type?: unknown }).type;
        if (typeof type === "string") return type;
    }
    return undefined;
};

const emitPermission = (
    data: Record<string, unknown>,
    context: OpenCodeEventContext,
) => {
    const permission = data as unknown as OpenCodePermissionRequest;
    if (
        typeof permission.id !== "string" ||
        typeof permission.action !== "string" ||
        !Array.isArray(permission.resources)
    ) {
        return;
    }

    const toolID = permission.source?.id ?? permission.id;
    const name = context.toolNames.get(toolID) ?? permission.action;
    context.onPermission(permission, toolID);
    context.send({
        requestId: context.requestId,
        type: "tool-proposed",
        tool: createToolCall(
            toolID,
            name,
            permissionArguments(permission),
            true,
        ),
    });
};

const BOOLEAN_FORM_OPTIONS = [
    { label: "Yes", value: "true" },
    { label: "No", value: "false" },
];

// OpenCode v2 replaced the standalone question event with a generic form
// payload. Project form fields into the same question shape the sidebar card
// already renders while keeping the raw fields on the request so the reply can
// be encoded back into the form answer object.
function formFieldToPrompt(field: OpenCodeFormField): OpenCodeQuestionPrompt {
    const options =
        field.type === "boolean"
            ? BOOLEAN_FORM_OPTIONS
            : (field.options ?? []).map((option) => ({
                  label: option.label || option.value,
                  description: option.description,
              }));
    return {
        ...(field.title ? { header: field.title } : {}),
        question: field.description || field.title || field.key,
        ...(options.length > 0 ? { options } : {}),
        multiple: field.type === "multiselect",
        custom: field.type === "boolean" ? false : (field.custom ?? true),
    };
}

const emitForm = (form: OpenCodeFormInfo, context: OpenCodeEventContext) => {
    if (!form?.id || !form.sessionID || !Array.isArray(form.fields)) return;
    const questions = form.fields.map(formFieldToPrompt);
    if (questions.length === 0) return;
    context.onQuestion({
        requestID: form.id,
        sessionID: form.sessionID,
        questions,
        fields: form.fields,
    });
    context.send({
        requestId: context.requestId,
        type: "question-asked",
        question: {
            requestId: form.id,
            sessionId: form.sessionID,
            questions,
        },
    });
};

const emitQuestion = (
    data: Record<string, unknown>,
    context: OpenCodeEventContext,
) => {
    const question = data as unknown as OpenCodeQuestionRequest;
    const requestID =
        typeof question.requestID === "string"
            ? question.requestID
            : typeof question.id === "string"
              ? question.id
              : null;
    if (
        !requestID ||
        !question.sessionID ||
        !Array.isArray(question.questions)
    ) {
        return;
    }
    context.onQuestion({ ...question, requestID });
    context.send({
        requestId: context.requestId,
        type: "question-asked",
        question: {
            requestId: requestID,
            sessionId: question.sessionID,
            questions: question.questions,
        },
    });
};

// OpenCode streams the whole server's event bus. Filtering here by the root
// session keeps a subagent's text and tool calls from appearing as if the main
// agent ran them. Approvals and questions are the exception: a child run waits
// on them just like the root, so dropping those would hang the turn. Text and
// reasoning use deltas only; the matching part.updated and *.ended events
// would duplicate the transcript.
export function handleOpenCodeEvent(
    event: OpenCodeEvent,
    context: OpenCodeEventContext,
) {
    const data = event.data ?? {};
    const form =
        event.type === "form.created" &&
        data.form &&
        typeof data.form === "object"
            ? (data.form as OpenCodeFormInfo)
            : undefined;
    const eventSessionID =
        typeof data.sessionID === "string" ? data.sessionID : form?.sessionID;

    // Session creation is the only place OpenCode reports the parent link that
    // identifies a subagent. Register it before the root-session filter drops
    // the child's own events.
    if (event.type === "session.created") {
        if (eventSessionID && typeof data.parentID === "string") {
            context.subagentSessions.register(eventSessionID, data.parentID);
        }
        return;
    }

    if (eventSessionID && eventSessionID !== context.sessionID) {
        if (!context.subagentSessions.isDescendant(eventSessionID)) return;
        // Child tool names are still needed to label the approval prompt. Nothing
        // else from the child is forwarded, so the transcript keeps one task card
        // instead of interleaving the subagent's own rows.
        if (event.type === "session.tool.input.started") {
            if (typeof data.id === "string" && typeof data.name === "string") {
                context.toolNames.set(data.id, data.name);
            }
            return;
        }
        if (event.type === "permission.asked") {
            emitPermission(data, context);
            return;
        }
        if (
            event.type === "question.asked" ||
            event.type === "question.v2.asked"
        ) {
            emitQuestion(data, context);
            return;
        }
        if (form) {
            emitForm(form, context);
        }
        return;
    }

    if (event.type === "session.reasoning.delta") {
        const thought = data.delta;
        if (typeof thought === "string" && thought) {
            context.send({
                requestId: context.requestId,
                type: "thought",
                thought,
            });
        }
        return;
    }

    if (event.type === "session.text.delta") {
        const delta = data.delta;
        if (typeof delta === "string" && delta) {
            context.send({
                requestId: context.requestId,
                type: "delta",
                delta,
            });
        }
        return;
    }

    if (event.type === "session.tool.input.started") {
        if (typeof data.id === "string" && typeof data.name === "string") {
            context.toolNames.set(data.id, data.name);
        }
        return;
    }

    if (event.type === "session.tool.called") {
        if (typeof data.id !== "string") return;
        const name =
            context.toolNames.get(data.id) ??
            (typeof data.name === "string" ? data.name : "tool");
        context.toolNames.set(data.id, name);
        // The question tool's arguments are the same prompts already delivered by
        // question.asked. A tool card would duplicate them as a raw JSON dump and
        // spin forever while the dedicated question card waits for the answer.
        if (HIDDEN_AGENT_TOOL_NAMES.has(name) || isAxonBridgeToolName(name))
            return;
        const input =
            data.input && typeof data.input === "object"
                ? (data.input as Record<string, unknown>)
                : {};
        context.toolInputs.set(data.id, input);
        context.send({
            requestId: context.requestId,
            type: "tool-started",
            tool: createToolCall(data.id, name, input),
        });
        return;
    }

    if (event.type === "permission.asked") {
        emitPermission(data, context);
        return;
    }

    if (event.type === "question.asked" || event.type === "question.v2.asked") {
        emitQuestion(data, context);
        return;
    }

    if (form) {
        emitForm(form, context);
        return;
    }

    if (
        event.type === "session.tool.success" ||
        event.type === "session.tool.failed"
    ) {
        if (typeof data.id !== "string") return;
        const ok = event.type === "session.tool.success";
        const name =
            context.toolNames.get(data.id) ??
            (typeof data.name === "string" ? data.name : "tool");
        // Suppress the matching result for hidden tools too; otherwise the result
        // upsert would recreate the card the started event intentionally skipped.
        if (HIDDEN_AGENT_TOOL_NAMES.has(name) || isAxonBridgeToolName(name))
            return;
        const result = toolResultText(data);
        context.send({
            requestId: context.requestId,
            type: "tool-result",
            tool: createToolCall(
                data.id,
                name,
                context.toolInputs.get(data.id) ?? {},
            ),
            toolResult: {
                callId: data.id,
                ok,
                ...(ok
                    ? { result }
                    : { message: result || "OpenCode tool failed." }),
            },
        });
        return;
    }

    if (event.type === "session.status") {
        const status = statusKind(data.status);
        if (status === "busy") {
            context.send({
                requestId: context.requestId,
                type: "status",
                status: "Working...",
            });
        } else if (status === "retry") {
            context.send({
                requestId: context.requestId,
                type: "status",
                status: "Retrying...",
            });
        }
        return;
    }

    if (event.type === "session.step.started") {
        context.send({
            requestId: context.requestId,
            type: "status",
            status: "Thinking...",
        });
        return;
    }

    if (event.type === "session.retry.scheduled") {
        context.send({
            requestId: context.requestId,
            type: "status",
            status: "Retrying...",
        });
        return;
    }

    if (event.type === "session.compaction.started") {
        context.send({
            requestId: context.requestId,
            type: "status",
            status: "Compacting context...",
        });
        return;
    }

    if (event.type === "session.compaction.ended") {
        const reason =
            typeof data.reason === "string" && data.reason
                ? data.reason
                : "auto";
        context.send({
            requestId: context.requestId,
            type: "status",
            status: `Context compacted (${reason}).`,
        });
        // Compaction shrinks what the next prompt carries. Pushing the current
        // usage now and refreshing the estimate keeps the footer from sitting on
        // the pre-compaction percentage until the next model step reports usage.
        context.send({
            requestId: context.requestId,
            type: "usage",
            usage: { ...context.usage.usage },
        });
        context.refreshContext();
        return;
    }

    if (event.type === "session.compaction.failed") {
        context.send({
            requestId: context.requestId,
            type: "status",
            status: `Context compaction failed: ${openCodeErrorMessage(
                data,
                "OpenCode compaction failed.",
            )}`,
        });
        return;
    }

    // A failed step is not always terminal because the provider may schedule a
    // retry next. Recording its usage and showing the reason keeps a retry turn
    // visible without ending the stream before recovery has a chance to run.
    if (event.type === "session.step.failed") {
        applyOpenCodeUsageEvent(context.usage, data, false);
        context.send({
            requestId: context.requestId,
            type: "status",
            status: `Step failed: ${openCodeErrorMessage(
                data,
                "OpenCode step failed.",
            )}`,
        });
        context.send({
            requestId: context.requestId,
            type: "usage",
            usage: { ...context.usage.usage },
        });
        context.refreshContext();
        return;
    }

    if (
        event.type === "session.usage.updated" ||
        event.type === "session.step.ended"
    ) {
        applyOpenCodeUsageEvent(
            context.usage,
            data,
            event.type === "session.usage.updated",
        );
        context.send({
            requestId: context.requestId,
            type: "usage",
            usage: { ...context.usage.usage },
        });
        context.refreshContext();
        return;
    }

    if (event.type === "session.execution.started") {
        context.onExecutionStarted();
        context.send({
            requestId: context.requestId,
            type: "status",
            status: "Thinking...",
        });
        return;
    }

    // Background subagents and commands complete in another session and wake
    // this one with an internal synthetic user message. Show that the parent is
    // resuming instead of pasting the provider's background-result wrapper into
    // the transcript; the parent's next text is the user-facing answer.
    if (event.type === "session.synthetic") {
        const text = data.text;
        if (typeof text === "string") {
            const match = /^<background-result\b[^>]*\skind="([^"]+)"/.exec(
                text,
            );
            if (match) {
                context.send({
                    requestId: context.requestId,
                    type: "status",
                    status:
                        match[1] === "subagent"
                            ? "Background subagent finished."
                            : "Background job finished.",
                });
            }
        }
        return;
    }

    if (event.type === "session.execution.succeeded") {
        context.onExecutionSucceeded();
        return;
    }

    if (event.type === "session.execution.interrupted") {
        context.send({
            requestId: context.requestId,
            type: "cancelled",
            error: "OpenCode run was interrupted.",
        });
        context.onDone();
        return;
    }

    if (
        event.type === "session.execution.failed" ||
        event.type === "session.error"
    ) {
        context.send({
            requestId: context.requestId,
            type: "error",
            error: openCodeErrorMessage(data, "OpenCode run failed."),
        });
        context.onDone();
    }
}
