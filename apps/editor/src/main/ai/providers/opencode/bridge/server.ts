/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { randomBytes } from "node:crypto";
import http from "node:http";
import {
    callOpenCodeMcpTool,
    listOpenCodeMcpTools,
    type OpenCodeMcpToolContext,
} from "./tools";

const MAX_REQUEST_BYTES = 20 * 1024 * 1024;
const PROTOCOL_VERSION_FALLBACK = "2025-11-25";

let activeContext: OpenCodeMcpToolContext | null = null;
let bridgePromise: Promise<{ url: string; token: string }> | null = null;

export function setOpenCodeMcpContext(context: OpenCodeMcpToolContext) {
    activeContext = context;
}

export function clearOpenCodeMcpContext(requestId: string) {
    if (activeContext?.requestId === requestId) activeContext = null;
}

function readBody(request: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let total = 0;
        request.on("data", (chunk: Buffer) => {
            total += chunk.length;
            if (total > MAX_REQUEST_BYTES) {
                reject(new Error("Request body is too large."));
                request.destroy();
                return;
            }
            chunks.push(chunk);
        });
        request.on("end", () =>
            resolve(Buffer.concat(chunks).toString("utf8")),
        );
        request.on("error", reject);
    });
}

interface JsonRpcRequest {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
}

async function handleMcpMessage(message: JsonRpcRequest) {
    const id = message.id ?? null;
    if (message.method === "initialize") {
        const requested = message.params?.protocolVersion;
        return {
            jsonrpc: "2.0",
            id,
            result: {
                protocolVersion:
                    typeof requested === "string"
                        ? requested
                        : PROTOCOL_VERSION_FALLBACK,
                capabilities: { tools: {} },
                serverInfo: { name: "axon", version: "1.0.0" },
            },
        };
    }
    if (message.method === "tools/list") {
        return {
            jsonrpc: "2.0",
            id,
            result: { tools: listOpenCodeMcpTools() },
        };
    }
    if (message.method === "tools/call") {
        const name =
            typeof message.params?.name === "string" ? message.params.name : "";
        const rawArgs = message.params?.arguments;
        const args =
            rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)
                ? (rawArgs as Record<string, unknown>)
                : {};
        const context = activeContext;
        if (!context) {
            return {
                jsonrpc: "2.0",
                id,
                result: {
                    content: [
                        {
                            type: "text",
                            text: "Axon tools are not attached to an active chat.",
                        },
                    ],
                    isError: true,
                },
            };
        }
        const outcome = await callOpenCodeMcpTool({ name, args, context });
        return {
            jsonrpc: "2.0",
            id,
            result: {
                content: [{ type: "text", text: outcome.text }],
                ...(outcome.isError ? { isError: true } : {}),
            },
        };
    }
    if (message.method === "ping") {
        return { jsonrpc: "2.0", id, result: {} };
    }
    if (message.id === undefined || message.id === null) return null;
    return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: "Method not found." },
    };
}

function respondJson(
    response: http.ServerResponse,
    payload: unknown,
    status = 200,
) {
    if (response.writableEnded) return;
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(payload));
}

async function handleRequest(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    token: string,
) {
    const expectedPath = `/mcp/${token}`;
    const authorization = request.headers.authorization;
    if (request.url !== expectedPath || authorization !== `Bearer ${token}`) {
        response.writeHead(404);
        response.end();
        return;
    }
    if (request.method === "GET") {
        // Stateless bridge: no server-initiated notifications stream is needed.
        response.writeHead(405);
        response.end();
        return;
    }
    if (request.method !== "POST") {
        response.writeHead(405);
        response.end();
        return;
    }
    let body: string;
    try {
        body = await readBody(request);
    } catch (error) {
        respondJson(
            response,
            {
                jsonrpc: "2.0",
                id: null,
                error: {
                    code: -32600,
                    message:
                        error instanceof Error
                            ? error.message
                            : "Invalid request.",
                },
            },
            413,
        );
        return;
    }
    let message: JsonRpcRequest;
    try {
        message = JSON.parse(body) as JsonRpcRequest;
    } catch {
        respondJson(
            response,
            {
                jsonrpc: "2.0",
                id: null,
                error: { code: -32700, message: "Parse error." },
            },
            400,
        );
        return;
    }
    if (
        typeof message.method === "string" &&
        message.method.startsWith("notifications/")
    ) {
        response.writeHead(202);
        response.end();
        return;
    }
    const reply = await handleMcpMessage(message);
    if (!reply) {
        response.writeHead(202);
        response.end();
        return;
    }
    respondJson(response, reply);
}

// One localhost MCP endpoint is shared by the managed OpenCode server. The
// random path and bearer token keep other local processes from driving Axon
// tools even though the listener binds to loopback.
export function ensureOpenCodeMcpBridge(): Promise<{
    url: string;
    token: string;
}> {
    if (bridgePromise) return bridgePromise;
    const token = randomBytes(24).toString("hex");
    bridgePromise = new Promise((resolve, reject) => {
        const server = http.createServer((request, response) => {
            void handleRequest(request, response, token);
        });
        server.once("error", (error) => {
            bridgePromise = null;
            reject(error);
        });
        server.listen(0, "127.0.0.1", () => {
            const address = server.address();
            if (!address || typeof address === "string") {
                bridgePromise = null;
                reject(
                    new Error("Could not allocate the Axon MCP bridge port."),
                );
                return;
            }
            // The bridge lives for the app lifetime; unref keeps it from holding the
            // Electron process open during shutdown.
            server.unref();
            resolve({
                url: `http://127.0.0.1:${address.port}/mcp/${token}`,
                token,
            });
        });
    });
    return bridgePromise;
}
