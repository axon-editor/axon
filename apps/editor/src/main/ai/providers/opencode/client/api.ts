/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type OpenCodeServerHandle } from "../server/lifecycle";
import {
    type OpenCodeBackgroundJob,
    type OpenCodeBackgroundJobResponse,
    type OpenCodeContextUsage,
    type OpenCodeContextUsageResponse,
    type OpenCodeFormInfo,
    type OpenCodeFormValue,
    type OpenCodeModelResponse,
    type OpenCodePermissionDecision,
    type OpenCodeProviderResponse,
    type OpenCodeSession,
    type OpenCodeSessionModel,
    type OpenCodeSessionResponse,
} from "./types";

interface CreateSessionInput {
    directory: string;
    model: OpenCodeSessionModel;
    title?: string;
}

interface OpenCodeMcpRemoteConfig {
    type: "remote";
    url: string;
    headers?: Record<string, string>;
    protocol?: "legacy" | "auto" | "2026-07-28";
    timeout?: { startup?: number; catalog?: number; execution?: number };
}

export interface OpenCodeClient {
    addMcpServer: (
        name: string,
        config: OpenCodeMcpRemoteConfig,
        directory: string,
    ) => Promise<void>;
    backgroundJobs: (
        sessionID: string,
        signal?: AbortSignal,
    ) => Promise<OpenCodeBackgroundJob[]>;
    connectMcpServer: (name: string, directory: string) => Promise<void>;
    contextUsage: (
        sessionID: string,
        signal?: AbortSignal,
    ) => Promise<OpenCodeContextUsage>;
    createSession: (input: CreateSessionInput) => Promise<OpenCodeSession>;
    events: (signal: AbortSignal) => Promise<Response>;
    interrupt: (sessionID: string) => Promise<void>;
    listForms: (sessionID: string) => Promise<OpenCodeFormInfo[]>;
    models: () => Promise<OpenCodeModelResponse>;
    prompt: (sessionID: string, text: string) => Promise<void>;
    providers: () => Promise<OpenCodeProviderResponse>;
    cancelForm: (
        sessionID: string,
        formID: string,
        message?: string,
    ) => Promise<void>;
    replyForm: (
        sessionID: string,
        formID: string,
        answer: Record<string, OpenCodeFormValue>,
    ) => Promise<void>;
    replyPermission: (
        sessionID: string,
        requestID: string,
        decision: OpenCodePermissionDecision,
        message?: string,
    ) => Promise<void>;
    replyQuestion: (requestID: string, answers: string[][]) => Promise<void>;
    rejectQuestion: (requestID: string) => Promise<void>;
    setModel: (sessionID: string, model: OpenCodeSessionModel) => Promise<void>;
}

export function createOpenCodeClient(
    server: OpenCodeServerHandle,
): OpenCodeClient {
    const authorization = `Basic ${Buffer.from(
        `opencode:${server.password}`,
    ).toString("base64")}`;

    const request = async <T>(
        path: string,
        init: RequestInit = {},
    ): Promise<T> => {
        const response = await fetch(`${server.baseUrl}${path}`, {
            ...init,
            headers: {
                Authorization: authorization,
                ...(init.body ? { "content-type": "application/json" } : {}),
                ...(init.headers ?? {}),
            },
        });
        if (!response.ok) {
            const detail = await response.text();
            throw new Error(
                `OpenCode ${init.method ?? "GET"} ${path} returned ${response.status}: ${detail}`,
            );
        }
        if (response.status === 204) return undefined as T;
        const text = await response.text();
        return (text ? JSON.parse(text) : undefined) as T;
    };

    const mcpLocation = (directory: string) =>
        new URLSearchParams({ "location[directory]": directory }).toString();

    return {
        addMcpServer: async (name, config, directory) => {
            await request<void>(
                `/api/experimental/mcp/${encodeURIComponent(name)}?${mcpLocation(directory)}`,
                {
                    method: "PUT",
                    body: JSON.stringify({ config }),
                },
            );
        },

        backgroundJobs: async (sessionID, signal) => {
            const query = new URLSearchParams({
                sessionID,
                descendants: "true",
            });
            const response = await request<OpenCodeBackgroundJobResponse>(
                `/api/experimental/job?${query.toString()}`,
                { signal },
            );
            return response.data;
        },

        connectMcpServer: async (name, directory) => {
            await request<void>(
                `/api/experimental/mcp/${encodeURIComponent(name)}/connect?${mcpLocation(directory)}`,
                { method: "POST" },
            );
        },

        contextUsage: async (sessionID, signal) => {
            const response = await request<OpenCodeContextUsageResponse>(
                `/api/experimental/session/${encodeURIComponent(sessionID)}/context/usage`,
                { signal },
            );
            return response.data;
        },

        createSession: async (input) => {
            const response = await request<OpenCodeSessionResponse>(
                "/api/session",
                {
                    method: "POST",
                    body: JSON.stringify({
                        title: input.title,
                        model: input.model,
                        location: { directory: input.directory },
                    }),
                },
            );
            return response.data;
        },

        events: (signal) =>
            fetch(`${server.baseUrl}/api/event`, {
                headers: {
                    Authorization: authorization,
                    Accept: "text/event-stream",
                },
                signal,
            }),

        interrupt: async (sessionID) => {
            await request<void>(`/api/session/${sessionID}/interrupt`, {
                method: "POST",
            });
        },

        listForms: async (sessionID) => {
            const response = await request<{ data: OpenCodeFormInfo[] }>(
                `/api/session/${encodeURIComponent(sessionID)}/form`,
            );
            return response.data;
        },

        models: () => request<OpenCodeModelResponse>("/api/model"),

        cancelForm: async (sessionID, formID, message) => {
            const query = message ? `?${new URLSearchParams({ message })}` : "";
            await request<void>(
                `/api/session/${encodeURIComponent(sessionID)}/form/${encodeURIComponent(formID)}${query}`,
                { method: "DELETE" },
            );
        },

        replyForm: async (sessionID, formID, answer) => {
            await request<void>(
                `/api/session/${encodeURIComponent(sessionID)}/form/${encodeURIComponent(formID)}/reply`,
                {
                    method: "POST",
                    body: JSON.stringify({ answer }),
                },
            );
        },

        prompt: async (sessionID, text) => {
            await request<void>(`/api/session/${sessionID}/prompt`, {
                method: "POST",
                body: JSON.stringify({ text }),
            });
        },

        providers: () => request<OpenCodeProviderResponse>("/api/provider"),

        replyPermission: async (sessionID, requestID, decision, message) => {
            await request<void>(
                `/api/session/${sessionID}/permission/${requestID}/reply`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        decision,
                        ...(message ? { message } : {}),
                    }),
                },
            );
        },

        replyQuestion: async (requestID, answers) => {
            await request<void>(`/api/question/${requestID}/reply`, {
                method: "POST",
                body: JSON.stringify({ answers }),
            });
        },

        rejectQuestion: async (requestID) => {
            await request<void>(`/api/question/${requestID}/reject`, {
                method: "POST",
                body: JSON.stringify({}),
            });
        },

        setModel: async (sessionID, model) => {
            await request<void>(`/api/session/${sessionID}/model`, {
                method: "POST",
                body: JSON.stringify({ model }),
            });
        },
    };
}
