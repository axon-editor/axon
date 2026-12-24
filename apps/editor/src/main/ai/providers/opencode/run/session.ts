/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import os from "node:os";
import {
    type AiChatRequest,
    type AiChatStreamEvent,
    type AiUiToolResult,
} from "../../../../../shared/ai/ai";
import { createOpenCodeClient, type OpenCodeClient } from "../client/api";
import { readOpenCodeEvents } from "../client/sse";
import {
    type OpenCodeFormField,
    type OpenCodeFormValue,
    type OpenCodePermissionDecision,
    type OpenCodePermissionRequest,
    type OpenCodeQuestionRequest,
    type OpenCodeSessionModel,
} from "../client/types";
import { ensureOpenCodeServer } from "../server/lifecycle";
import { hasOpenCodeBackgroundWork } from "./background/hasBackgroundWork";
import { handleOpenCodeEvent } from "./events";
import { refreshOpenCodeContext } from "./usage/context/refreshContext";
import { createOpenCodeUsageState } from "./usage/state/createUsageState";
import { type OpenCodeUsageState } from "./usage/state/types";
import { createSubagentTracker } from "./subagent/createSubagentTracker";
import { type SubagentSessionTracker } from "./subagent/types";
import {
    clearOpenCodeMcpContext,
    ensureOpenCodeMcpBridge,
    setOpenCodeMcpContext,
} from "../bridge/server";
import { type OpenCodeMcpToolDeps } from "../bridge/tools";

const RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAY_MS = 500;
const MAX_HISTORY_MESSAGES = 20;
const AXON_MCP_SERVER_NAME = "axon";
// Tool calls can park on an Axon approval card while the user decides, so the
// OpenCode MCP client must not time out during that wait.
const AXON_MCP_EXECUTION_TIMEOUT_MS = 10 * 60 * 1000;

interface OpenCodeRun {
    requestId: string;
    client: OpenCodeClient | null;
    controller: AbortController;
    done: boolean;
    sessionID: string;
    send: (event: AiChatStreamEvent) => void;
    toolInputs: Map<string, Record<string, unknown>>;
    toolNames: Map<string, string>;
    usage: OpenCodeUsageState;
    permissionsByTool: Map<string, string>;
    questionsByRequest: Map<string, string>;
}

const runs = new Map<string, OpenCodeRun>();
const pendingPermissions = new Map<
    string,
    { run: OpenCodeRun; requestID: string; sessionID: string }
>();
const pendingQuestions = new Map<
    string,
    {
        run: OpenCodeRun;
        requestID: string;
        sessionID: string;
        fields?: OpenCodeFormField[];
    }
>();
const conversationSessions = new Map<string, string>();

function delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function clearPendingQuestions(run: OpenCodeRun) {
    for (const requestID of run.questionsByRequest.keys()) {
        pendingQuestions.delete(requestID);
    }
    run.questionsByRequest.clear();
}

function conversationKey(folderPath: string | null, conversationId?: string) {
    if (!conversationId) return null;
    return `${folderPath ?? ""}::${conversationId}`;
}

function parseModel(request: AiChatRequest): OpenCodeSessionModel {
    if (request.providerID && request.modelID) {
        return { providerID: request.providerID, id: request.modelID };
    }

    const model = request.model?.trim() ?? "";
    const separator = model.indexOf("/");
    if (separator > 0) {
        return {
            providerID: model.slice(0, separator),
            id: model.slice(separator + 1),
        };
    }

    throw new Error("An OpenCode model is required for this request.");
}

function buildPrompt(request: AiChatRequest, includeHistory: boolean) {
    const contextLines: string[] = [];
    if (request.activeFilePath) {
        contextLines.push(`Active file: ${request.activeFilePath}`);
    }
    if (request.diagnostics.length > 0) {
        contextLines.push(
            `Diagnostics: ${request.diagnostics.length} problems`,
        );
    }
    if (request.files.length > 0) {
        contextLines.push(
            `Context files: ${request.files.map((file) => file.path).join(", ")}`,
        );
    }

    let prompt = request.prompt;
    if (contextLines.length > 0) {
        prompt = `[Axon context]\n${contextLines.join("\n")}\n\n${prompt}`;
    }

    // OpenCode keeps history server-side, so only a brand-new session needs the
    // restored Axon transcript. Sending it on every turn would duplicate context.
    if (includeHistory && request.conversation.length > 0) {
        const history = request.conversation
            .slice(-MAX_HISTORY_MESSAGES)
            .map(
                (message) =>
                    `${message.role === "user" ? "User" : "Assistant"}: ${message.content.slice(0, 4_000)}`,
            )
            .join("\n\n");
        prompt = `[Prior conversation]\n${history}\n\n[Current request]\n${prompt}`;
    }

    return prompt;
}

async function resolveSession(
    run: OpenCodeRun,
    request: AiChatRequest,
    model: OpenCodeSessionModel,
) {
    const client = run.client;
    if (!client) throw new Error("OpenCode client is not ready.");

    const key = conversationKey(request.folderPath, request.conversationId);
    const persistedSessionID = request.backendSessionId?.trim();
    if (persistedSessionID) {
        try {
            await client.setModel(persistedSessionID, model);
            if (key) conversationSessions.set(key, persistedSessionID);
            return { sessionID: persistedSessionID, isNew: false };
        } catch {
            // The persisted id can outlive the OpenCode session if the user cleared
            // OpenCode's data. Fall through so the next attempt creates a new one.
            if (key) conversationSessions.delete(key);
        }
    }

    const existingSessionID = key ? conversationSessions.get(key) : undefined;
    if (existingSessionID) {
        try {
            await client.setModel(existingSessionID, model);
            return { sessionID: existingSessionID, isNew: false };
        } catch {
            // A server restart or a conversation deleted outside Axon invalidates the
            // cached id. Fall through and create a fresh session rather than failing
            // the request outright.
            if (key) conversationSessions.delete(key);
        }
    }

    const session = await client.createSession({
        directory: request.folderPath ?? os.homedir(),
        model,
        title: request.prompt.slice(0, 60) || "Axon conversation",
    });
    if (key) conversationSessions.set(key, session.id);
    return { sessionID: session.id, isNew: true };
}

function finishRun(run: OpenCodeRun, sendDone: boolean) {
    if (run.done) return;
    run.done = true;
    runs.delete(run.requestId);
    for (const toolID of run.permissionsByTool.keys()) {
        pendingPermissions.delete(toolID);
    }
    run.permissionsByTool.clear();
    clearPendingQuestions(run);
    clearOpenCodeMcpContext(run.requestId);
    run.toolInputs.clear();
    run.toolNames.clear();
    run.controller.abort();
    if (sendDone) {
        run.send({
            requestId: run.requestId,
            type: "done",
            done: true,
        });
    }
}

async function consumeEvents(
    run: OpenCodeRun,
    onReady: () => void,
    subagentSessions: SubagentSessionTracker,
) {
    let ready = onReady;
    let attempts = 0;
    // A turn can finish its current execution while a background subagent is
    // still running. The version increments on new execution events so a job
    // check started for the previous execution cannot finish the whole request
    // after the parent has already been woken.
    let activeExecution = false;
    let executionVersion = 0;

    const finishAfterBackgroundCheck = () => {
        activeExecution = false;
        const version = ++executionVersion;
        const client = run.client;
        if (!client) {
            finishRun(run, true);
            return;
        }
        void hasOpenCodeBackgroundWork(
            client,
            run.sessionID,
            run.controller.signal,
        ).then((hasBackgroundWork) => {
            if (run.done || executionVersion !== version || activeExecution) {
                return;
            }
            if (hasBackgroundWork) {
                run.send({
                    requestId: run.requestId,
                    type: "status",
                    status: "Waiting for background work...",
                });
                return;
            }
            // A null result means an older server without the experimental job
            // endpoint. Finishing preserves its previous behavior.
            finishRun(run, true);
        });
    };

    while (!run.done && attempts < RECONNECT_ATTEMPTS) {
        try {
            const client = run.client;
            if (!client) throw new Error("OpenCode client is not ready.");
            const response = await client.events(run.controller.signal);
            if (!response.ok) {
                throw new Error(
                    `OpenCode event stream returned ${response.status}.`,
                );
            }
            ready();
            ready = () => {};

            for await (const event of readOpenCodeEvents(response)) {
                if (run.done) break;
                handleOpenCodeEvent(event, {
                    requestId: run.requestId,
                    sessionID: run.sessionID,
                    send: run.send,
                    toolInputs: run.toolInputs,
                    toolNames: run.toolNames,
                    subagentSessions,
                    usage: run.usage,
                    refreshContext: () => {
                        refreshOpenCodeContext({
                            client: run.client,
                            sessionID: run.sessionID,
                            state: run.usage,
                            requestId: run.requestId,
                            send: run.send,
                            isDone: () => run.done,
                        });
                    },
                    onDone: () => finishRun(run, true),
                    onExecutionStarted: () => {
                        activeExecution = true;
                        executionVersion += 1;
                    },
                    onExecutionSucceeded: finishAfterBackgroundCheck,
                    onPermission: (
                        permission: OpenCodePermissionRequest,
                        toolID: string,
                    ) => {
                        pendingPermissions.set(toolID, {
                            run,
                            requestID: permission.id,
                            // A subagent approval must be replied to on the child session
                            // path. Falling back to the root keeps older payloads working
                            // where the session field was absent.
                            sessionID: permission.sessionID || run.sessionID,
                        });
                        run.permissionsByTool.set(toolID, permission.id);
                    },
                    onQuestion: (question: OpenCodeQuestionRequest) => {
                        const requestID = question.requestID ?? question.id;
                        if (!requestID) return;
                        pendingQuestions.set(requestID, {
                            run,
                            requestID,
                            sessionID: question.sessionID || run.sessionID,
                            fields: question.fields,
                        });
                        run.questionsByRequest.set(requestID, requestID);
                    },
                });
            }

            if (run.done) return;
            // The event bus is long-lived. A normal close before a terminal event is
            // a disconnect, not a completed run, so it consumes a reconnect attempt.
            attempts += 1;
            if (attempts >= RECONNECT_ATTEMPTS) {
                run.send({
                    requestId: run.requestId,
                    type: "error",
                    error: "OpenCode event stream disconnected.",
                });
                finishRun(run, false);
                return;
            }
            await delay(RECONNECT_DELAY_MS * attempts);
        } catch (error) {
            if (run.controller.signal.aborted || run.done) return;
            attempts += 1;
            if (attempts >= RECONNECT_ATTEMPTS) {
                run.send({
                    requestId: run.requestId,
                    type: "error",
                    error:
                        error instanceof Error
                            ? error.message
                            : "OpenCode event stream disconnected.",
                });
                finishRun(run, false);
                return;
            }
            await delay(RECONNECT_DELAY_MS * attempts);
        }
    }
}

export async function startOpenCodeRun(input: {
    requestId: string;
    request: AiChatRequest;
    send: (event: AiChatStreamEvent) => void;
    tools?: OpenCodeMcpToolDeps;
}) {
    const { requestId, request, send } = input;
    const run: OpenCodeRun = {
        requestId,
        client: null,
        controller: new AbortController(),
        done: false,
        sessionID: "",
        send,
        toolInputs: new Map(),
        toolNames: new Map(),
        usage: createOpenCodeUsageState(),
        permissionsByTool: new Map(),
        questionsByRequest: new Map(),
    };
    runs.set(requestId, run);

    try {
        // Let the IPC invoke response reach the renderer before any synchronous
        // validation error can be emitted on the event channel.
        await delay(0);
        const model = parseModel(request);
        const server = await ensureOpenCodeServer(
            request.folderPath ?? os.homedir(),
        );
        if (run.done) return;
        run.client = createOpenCodeClient(server);

        if (input.tools) {
            try {
                const bridge = await ensureOpenCodeMcpBridge();
                setOpenCodeMcpContext({
                    ...input.tools,
                    requestId,
                    send,
                    signal: run.controller.signal,
                });
                const directory = request.folderPath ?? os.homedir();
                await run.client.addMcpServer(
                    AXON_MCP_SERVER_NAME,
                    {
                        type: "remote",
                        url: bridge.url,
                        headers: { Authorization: `Bearer ${bridge.token}` },
                        protocol: "legacy",
                        timeout: { execution: AXON_MCP_EXECUTION_TIMEOUT_MS },
                    },
                    directory,
                );
                // PUT creates the server entry; connect starts the handshake now so the
                // first prompt already sees Axon tools in its catalog.
                await run.client
                    .connectMcpServer(AXON_MCP_SERVER_NAME, directory)
                    .catch(() => {});
            } catch (error) {
                send({
                    requestId,
                    type: "status",
                    status: `Axon tools unavailable: ${
                        error instanceof Error ? error.message : "bridge failed"
                    }`,
                });
            }
        }

        const { sessionID, isNew } = await resolveSession(run, request, model);
        if (run.done) return;
        run.sessionID = sessionID;
        const subagentSessions = createSubagentTracker(sessionID);

        let markReady: () => void = () => {};
        const ready = new Promise<void>((resolve) => {
            markReady = resolve;
        });
        void consumeEvents(run, markReady, subagentSessions);
        // Do not let a slow event stream hold the prompt forever. The event bus is
        // local, so one second is generous; if it is not ready by then, the prompt
        // still needs to reach OpenCode and the reconnect loop can catch up.
        await Promise.race([ready, delay(1_000)]);
        if (run.done) return;

        // The renderer only starts accepting events after the invoke response
        // returns the request id. Sending these after the server, session, and
        // event subscription are ready keeps them from being dropped by that
        // handshake.
        send({ requestId, type: "session", sessionId: sessionID });
        send({ requestId, type: "status", status: "Thinking..." });
        await run.client.prompt(sessionID, buildPrompt(request, isNew));
    } catch (error) {
        if (!run.done) {
            send({
                requestId,
                type: "error",
                error:
                    error instanceof Error
                        ? error.message
                        : "OpenCode could not start this request.",
            });
            finishRun(run, false);
        }
    }
}

export function hasActiveOpenCodeRun(): boolean {
    return runs.size > 0;
}

export function cancelOpenCodeRun(requestId: string): boolean {
    const run = runs.get(requestId);
    if (!run) return false;

    if (run.client && run.sessionID) {
        void run.client.interrupt(run.sessionID).catch(() => {});
    }
    run.send({
        requestId,
        type: "cancelled",
        error: "Request cancelled.",
    });
    finishRun(run, false);
    return true;
}

export function resolveOpenCodePermission(result: AiUiToolResult): boolean {
    const permission = pendingPermissions.get(result.callId);
    if (!permission) return false;

    pendingPermissions.delete(result.callId);
    permission.run.permissionsByTool.delete(result.callId);

    const decision: OpenCodePermissionDecision =
        result.rejected || !result.ok
            ? "reject"
            : result.allowForSession
              ? "always"
              : "once";
    const client = permission.run.client;
    if (client) {
        void client
            .replyPermission(
                permission.sessionID,
                permission.requestID,
                decision,
                result.message,
            )
            .catch(() => {});
    }
    return true;
}

function formFieldAnswer(
    field: OpenCodeFormField,
    rawAnswers: string[],
): OpenCodeFormValue {
    const encode = (value: string): string => {
        const option = field.options?.find(
            (candidate) =>
                candidate.label === value || candidate.value === value,
        );
        return option?.value ?? value;
    };
    if (field.type === "multiselect") return rawAnswers.map(encode);
    if (field.type === "boolean") {
        const selected = rawAnswers[0] ?? "";
        return /^(true|yes)$/i.test(encode(selected) || selected);
    }
    // The card appends custom text after any selected option; for single-value
    // fields the last entry is the user's final choice.
    const value =
        rawAnswers.length > 1
            ? rawAnswers[rawAnswers.length - 1]
            : rawAnswers[0];
    if (value === undefined) return "";
    const encoded = encode(value);
    if (field.type === "number" || field.type === "integer") {
        const parsed = Number(encoded);
        return Number.isFinite(parsed) ? parsed : encoded;
    }
    return encoded;
}

export function buildOpenCodeFormAnswer(
    fields: OpenCodeFormField[],
    answers: string[][],
): Record<string, OpenCodeFormValue> {
    const answer: Record<string, OpenCodeFormValue> = {};
    fields.forEach((field, index) => {
        answer[field.key] = formFieldAnswer(field, answers[index] ?? []);
    });
    return answer;
}

export function resolveOpenCodeQuestion(result: AiUiToolResult): boolean {
    const question = pendingQuestions.get(result.callId);
    if (!question) return false;

    pendingQuestions.delete(result.callId);
    question.run.questionsByRequest.delete(result.callId);
    const client = question.run.client;
    if (client) {
        const rejected =
            result.questionRejected || result.rejected || !result.ok;
        // Current OpenCode servers park question prompts in forms; older servers
        // used the dedicated question API. Reply through whichever one created
        // this pending prompt so both transports keep working.
        const reply = question.fields
            ? rejected
                ? client.cancelForm(
                      question.sessionID,
                      question.requestID,
                      result.message ?? "Skipped by user.",
                  )
                : client.replyForm(
                      question.sessionID,
                      question.requestID,
                      buildOpenCodeFormAnswer(
                          question.fields,
                          result.questionAnswers ?? [],
                      ),
                  )
            : rejected
              ? client.rejectQuestion(question.requestID)
              : client.replyQuestion(
                    question.requestID,
                    result.questionAnswers ?? [],
                );
        void reply.catch(() => {});
    }
    return true;
}
