/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from "electron";
import {
    spawn,
    type ChildProcess,
    type ChildProcessWithoutNullStreams,
} from "child_process";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import type { DebuggerAdapterId } from "../../../shared/editor/debugging/debugger";
import type {
    DapClientEvent,
    DapBreakpoint,
    DapLaunchRequest,
    DapSourceBreakpoint,
    DapSessionSnapshot,
    DapStackFrame,
    DapThread,
    DapVariable,
} from "../../../shared/editor/debugging/dap";
import { getDeveloperToolSpawnEnvironment } from "../../process/environment";
import { resolveRuntimeCommand } from "../../languageTools/install/ecosystemInstaller";
import { NodeRuntimeManager } from "../setup/runtime/nodeRuntime";
import { DelveRuntimeManager } from "../setup/runtime/delveRuntime";
import { resolveNativeDebugger } from "../setup/native/nativeDebugger";
import { CodeLldbRuntimeManager } from "../setup/runtime/codelldbRuntime";
import type { DapTransport } from "./transport/transport";
import { connectTcpTransport } from "./transport/tcpTransport";
import { createStdioTransport } from "./transport/stdioTransport";
import { resolveNativeLaunchRequest } from "../setup/launch/nativeLaunch";

const MAX_CONSOLE_ENTRIES = 100;
const MAX_PACKET_BYTES = 16 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 30_000;

interface DapResponse {
    type: "response";
    request_seq: number;
    command: string;
    success: boolean;
    message?: string;
    body?: Record<string, unknown>;
}

interface DapEvent {
    type: "event";
    event: string;
    body?: Record<string, unknown>;
}

function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};
}

// Adapter commands stay here so language contributions describe capabilities while
// the session owns the security-sensitive decision about which executable may run.
function adapterCommand(
    adapterId: DebuggerAdapterId,
    nodeCommand?: string,
    goCommand?: string,
    nativeCommand?: string,
    nativeTransport: "stdio" | "tcp" = "stdio",
) {
    const root = path.join(app.getPath("userData"), "debugger-adapters");
    if (adapterId === "node") {
        if (!nodeCommand)
            throw new Error(
                "Node.js is required before starting the managed js-debug adapter.",
            );
        return {
            command: nodeCommand,
            args: [
                path.join(root, "node", "js-debug", "src", "dapDebugServer.js"),
            ],
        };
    }
    if (adapterId === "go") {
        if (!goCommand)
            throw new Error(
                "The managed Delve adapter is required before starting Go debugging.",
            );
        return { command: goCommand, args: ["dap"] };
    }
    if (adapterId === "cpp" || adapterId === "rust") {
        if (!nativeCommand)
            throw new Error(
                "A native DAP adapter is required before starting C/C++ or Rust debugging.",
            );
        return {
            command: nativeCommand,
            args: nativeTransport === "tcp" ? ["--port", "0"] : [],
        };
    }
    if (adapterId === "python") {
        const python =
            process.platform === "win32"
                ? path.join(root, "python", "Scripts", "python.exe")
                : path.join(root, "python", "bin", "python");
        return { command: python, args: ["-m", "debugpy.adapter"] };
    }
    throw new Error("Managed Node.js debugging is not available yet.");
}

export class DapSession {
    readonly snapshot: DapSessionSnapshot;
    private readonly process: ChildProcess;
    private readonly transport: DapTransport;
    private readonly pending = new Map<
        number,
        {
            resolve: (response: DapResponse) => void;
            reject: (error: Error) => void;
            timeout: NodeJS.Timeout;
        }
    >();
    private sequence = 0;
    private input = Buffer.alloc(0);

    constructor(
        request: DapLaunchRequest,
        private readonly publish: (event: DapClientEvent) => void,
        environment: NodeJS.ProcessEnv,
        nodeCommand?: string,
        goCommand?: string,
        nativeCommand?: string,
        nativeTransport: "stdio" | "tcp" = "stdio",
        transport?: DapTransport,
        existingProcess?: ChildProcess,
    ) {
        const adapter = adapterCommand(
            request.adapterId,
            nodeCommand,
            goCommand,
            nativeCommand,
            nativeTransport,
        );
        this.snapshot = {
            sessionId: randomUUID(),
            adapterId: request.adapterId,
            state: "starting",
            threads: [],
            stackFrames: [],
            variables: [],
            breakpoints: [],
            currentThreadId: null,
            currentFrameId: null,
            console: [],
            error: null,
        };
        this.process =
            existingProcess ??
            spawn(adapter.command, adapter.args, {
                cwd: request.cwd,
                env: environment,
                shell: false,
                stdio: ["pipe", "pipe", "pipe"],
                windowsHide: true,
            });
        this.transport =
            transport ??
            createStdioTransport(
                this.process as ChildProcessWithoutNullStreams,
            );
        this.transport.onData((chunk: Buffer) => this.consume(chunk));
        this.process.stderr?.on("data", (chunk: Buffer) =>
            this.addConsole("stderr", chunk.toString("utf8")),
        );
        this.transport.onError((error) => this.fail(error.message));
        this.transport.onClose(() => {
            this.rejectPending(
                new Error("Debugger adapter closed the transport."),
            );
            if (this.snapshot.state !== "error")
                this.snapshot.state = "terminated";
            this.emit();
            this.publish({
                type: "closed",
                sessionId: this.snapshot.sessionId,
            });
        });
        void this.initialize(request).catch((error: unknown) => {
            this.fail(
                error instanceof Error
                    ? error.message
                    : "Debugger session initialization failed.",
            );
        });
    }

    static async create(
        request: DapLaunchRequest,
        publish: (event: DapClientEvent) => void,
    ) {
        // Resolve the login-shell environment before spawning. GUI launches do not
        // inherit the same PATH as the developer's terminal, especially on macOS.
        const environment = await getDeveloperToolSpawnEnvironment();
        const nodeRuntime =
            request.adapterId === "node"
                ? ((await resolveRuntimeCommand(["node"])) ?? {
                      command: await new NodeRuntimeManager().resolve(),
                  })
                : null;
        const goRuntime =
            request.adapterId === "go"
                ? await new DelveRuntimeManager().resolve()
                : null;
        const nativeRuntime =
            request.adapterId === "cpp" || request.adapterId === "rust"
                ? ((await resolveNativeDebugger()) ??
                  (await new CodeLldbRuntimeManager().resolve()))
                : null;
        const launchRequest =
            request.adapterId === "go"
                ? { ...request, cwd: await resolveGoModuleRoot(request.cwd) }
                : await resolveNativeLaunchRequest(request);
        const nativeTransport =
            nativeRuntime && "transport" in nativeRuntime
                ? nativeRuntime.transport
                : "stdio";
        if (nativeTransport === "tcp" && nativeRuntime)
            return createTcpSession(
                launchRequest,
                publish,
                environment,
                nativeRuntime.command,
            );
        return new DapSession(
            launchRequest,
            publish,
            environment,
            nodeRuntime?.command ?? undefined,
            goRuntime ?? undefined,
            nativeRuntime?.command,
            nativeTransport,
        );
    }

    request(command: string, argumentsValue?: Record<string, unknown>) {
        const requestSeq = ++this.sequence;
        // Register the resolver before writing because a fast adapter can answer
        // immediately, and the response must never arrive before it is tracked.
        const response = new Promise<DapResponse>((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.pending.delete(requestSeq);
                reject(new Error(`Debugger request timed out: ${command}.`));
            }, REQUEST_TIMEOUT_MS);
            this.pending.set(requestSeq, { resolve, reject, timeout });
        });
        const payload = JSON.stringify({
            seq: requestSeq,
            type: "request",
            command,
            arguments: argumentsValue,
        });
        const packet = Buffer.from(
            `Content-Length: ${Buffer.byteLength(payload, "utf8")}\r\n\r\n${payload}`,
            "utf8",
        );
        try {
            this.transport.write(packet);
        } catch (error) {
            const pending = this.pending.get(requestSeq);
            if (pending) {
                clearTimeout(pending.timeout);
                pending.reject(
                    error instanceof Error
                        ? error
                        : new Error("Debugger transport write failed."),
                );
                this.pending.delete(requestSeq);
            }
        }
        return response;
    }

    async selectFrame(frameId: number) {
        this.snapshot.currentFrameId = frameId;
        await this.refreshVariables(frameId);
        this.emit();
        return this.snapshot;
    }

    close() {
        this.rejectPending(new Error("Debugger session closed."));
        this.transport.close();
    }

    private async initialize(request: DapLaunchRequest) {
        const initialized = await this.request("initialize", {
            adapterID: request.adapterId,
            clientID: "axon",
            clientName: "Axon Editor",
            linesStartAt1: true,
            columnsStartAt1: true,
            pathFormat: "path",
            supportsVariablePaging: true,
        });
        if (!initialized.success)
            return this.fail(
                initialized.message ?? "Debugger initialization failed.",
            );
        const launchArguments: Record<string, unknown> = {
            program: request.program,
            cwd: request.cwd,
            args: request.args,
            noDebug: false,
            stopOnEntry: request.stopOnEntry,
        };
        if (request.adapterId === "rust")
            launchArguments.sourceLanguages = ["rust"];
        if (request.adapterId === "cpp")
            launchArguments.sourceLanguages = ["cpp"];
        if (request.adapterId === "go") {
            launchArguments.mode = request.mode ?? "debug";
            launchArguments.dlvCwd = request.cwd;
            launchArguments.buildFlags = request.buildFlags;
            launchArguments.env = request.env;
        }
        await this.syncBreakpoints(request.breakpoints ?? []);
        const launched = await this.request("launch", launchArguments);
        if (!launched.success)
            return this.fail(launched.message ?? "Debugger launch failed.");
        await this.request("configurationDone");
        this.snapshot.state = "running";
        this.emit();
    }

    private consume(chunk: Buffer) {
        this.input = Buffer.concat([this.input, chunk]);
        if (this.input.length > MAX_PACKET_BYTES)
            return this.fail(
                "Debugger adapter sent an oversized protocol message.",
            );
        while (true) {
            // stdout is a byte stream, not a message stream. The buffer handles both
            // split packets and multiple DAP packets delivered in one OS read.
            const headerEnd = this.input.indexOf("\r\n\r\n");
            if (headerEnd < 0) return;
            const header = this.input.subarray(0, headerEnd).toString("utf8");
            const length = Number(
                header.match(/Content-Length:\s*(\d+)/iu)?.[1],
            );
            if (!Number.isFinite(length))
                return this.fail(
                    "Debugger adapter sent an invalid protocol header.",
                );
            const packetEnd = headerEnd + 4 + length;
            if (this.input.length < packetEnd) return;
            const packet = this.input
                .subarray(headerEnd + 4, packetEnd)
                .toString("utf8");
            this.input = this.input.subarray(packetEnd);
            try {
                this.handleMessage(
                    JSON.parse(packet) as DapResponse | DapEvent,
                );
            } catch (error) {
                this.fail(
                    error instanceof Error
                        ? error.message
                        : "Debugger adapter sent invalid JSON.",
                );
            }
        }
    }

    private handleMessage(message: DapResponse | DapEvent) {
        if (message.type === "response") {
            // Responses are matched by sequence rather than command because several
            // requests can be in flight while a stopped event is being inspected.
            const pending = this.pending.get(message.request_seq);
            if (pending) {
                clearTimeout(pending.timeout);
                pending.resolve(message);
                this.pending.delete(message.request_seq);
            }
            return;
        }
        if (message.event === "stopped") {
            this.snapshot.state = "stopped";
            this.snapshot.currentThreadId =
                typeof asRecord(message.body).threadId === "number"
                    ? (asRecord(message.body).threadId as number)
                    : this.snapshot.currentThreadId;
            // Stack and variable data is only valid after the adapter reports a stop.
            void this.refreshStoppedState(
                this.snapshot.currentThreadId ?? undefined,
            ).catch((error: unknown) => {
                this.fail(
                    error instanceof Error
                        ? error.message
                        : "Debugger stopped-state refresh failed.",
                );
            });
        }
        if (message.event === "continued") this.snapshot.state = "running";
        if (message.event === "output") {
            const body = asRecord(message.body);
            this.addConsole(
                String(body.category ?? "console"),
                String(body.output ?? ""),
            );
        }
        if (message.event === "terminated" || message.event === "exited")
            this.snapshot.state = "terminated";
        this.emit();
    }

    private async refreshStoppedState(threadId?: number) {
        const threads = await this.request("threads");
        this.snapshot.threads =
            (asRecord(threads.body).threads as DapThread[] | undefined) ?? [];
        const selectedThread = threadId ?? this.snapshot.threads[0]?.id;
        if (!selectedThread) return this.emit();
        this.snapshot.currentThreadId = selectedThread;
        const stack = await this.request("stackTrace", {
            threadId: selectedThread,
        });
        const frames =
            (asRecord(stack.body).stackFrames as
                | Array<Record<string, unknown>>
                | undefined) ?? [];
        this.snapshot.stackFrames = frames.map(
            (frame): DapStackFrame => ({
                id: Number(frame.id),
                name: String(frame.name ?? "anonymous"),
                filePath:
                    typeof asRecord(frame.source).path === "string"
                        ? (asRecord(frame.source).path as string)
                        : null,
                lineNumber: typeof frame.line === "number" ? frame.line : null,
            }),
        );
        this.snapshot.currentFrameId = this.snapshot.stackFrames[0]?.id ?? null;
        // DAP exposes locals through scopes and variable references, so each stop
        // refreshes the chain instead of retaining stale values from the prior frame.
        await this.refreshVariables(this.snapshot.currentFrameId);
        this.emit();
    }

    private async refreshVariables(frameId: number | null) {
        if (frameId === null) {
            this.snapshot.variables = [];
            return;
        }
        const scopes = await this.request("scopes", { frameId });
        const scope = (
            asRecord(scopes.body).scopes as
                | Array<Record<string, unknown>>
                | undefined
        )?.[0];
        if (typeof scope?.variablesReference === "number") {
            const variables = await this.request("variables", {
                variablesReference: scope.variablesReference,
            });
            this.snapshot.variables = (
                (asRecord(variables.body).variables as
                    | Array<Record<string, unknown>>
                    | undefined) ?? []
            ).map(
                (variable): DapVariable => ({
                    name: String(variable.name ?? ""),
                    value: String(variable.value ?? ""),
                    variablesReference: Number(
                        variable.variablesReference ?? 0,
                    ),
                }),
            );
            return;
        }
        this.snapshot.variables = [];
    }

    private addConsole(category: string, output: string) {
        this.snapshot.console = [
            ...this.snapshot.console,
            { category, output },
        ].slice(-MAX_CONSOLE_ENTRIES);
        this.emit();
    }

    private fail(message: string) {
        this.snapshot.state = "error";
        this.snapshot.error = message;
        this.rejectPending(new Error(message));
        this.emit();
    }

    private emit() {
        // Clone collections at the IPC boundary so a later adapter event cannot
        // mutate a snapshot that the renderer is already rendering.
        this.publish({
            type: "snapshot",
            snapshot: {
                ...this.snapshot,
                threads: [...this.snapshot.threads],
                stackFrames: [...this.snapshot.stackFrames],
                variables: [...this.snapshot.variables],
                breakpoints: [...this.snapshot.breakpoints],
                console: [...this.snapshot.console],
            },
        });
    }

    private async syncBreakpoints(breakpoints: DapSourceBreakpoint[]) {
        const grouped = new Map<string, DapSourceBreakpoint[]>();
        for (const breakpoint of breakpoints) {
            const current = grouped.get(breakpoint.filePath) ?? [];
            current.push(breakpoint);
            grouped.set(breakpoint.filePath, current);
        }
        for (const [filePath, fileBreakpoints] of grouped) {
            const response = await this.request("setBreakpoints", {
                source: { path: filePath },
                breakpoints: fileBreakpoints.map((breakpoint) => ({
                    line: breakpoint.lineNumber,
                    column: breakpoint.column,
                })),
            });
            const adapterBreakpoints =
                (asRecord(response.body).breakpoints as
                    | Array<Record<string, unknown>>
                    | undefined) ?? [];
            this.snapshot.breakpoints.push(
                ...fileBreakpoints.map((breakpoint, index): DapBreakpoint => {
                    const adapterBreakpoint = adapterBreakpoints[index];
                    return {
                        id:
                            typeof adapterBreakpoint?.id === "number"
                                ? adapterBreakpoint.id
                                : null,
                        verified: adapterBreakpoint?.verified === true,
                        filePath,
                        lineNumber:
                            typeof adapterBreakpoint?.line === "number"
                                ? adapterBreakpoint.line
                                : breakpoint.lineNumber,
                        message:
                            typeof adapterBreakpoint?.message === "string"
                                ? adapterBreakpoint.message
                                : null,
                    };
                }),
            );
        }
        this.emit();
    }

    private rejectPending(error: Error) {
        for (const pending of this.pending.values()) {
            clearTimeout(pending.timeout);
            pending.reject(error);
        }
        this.pending.clear();
    }
}

async function resolveGoModuleRoot(startPath: string) {
    // Delve resolves packages relative to its working directory, so walking up
    // to go.mod keeps workspace launches stable when the active file is nested.
    let currentPath = startPath;
    while (true) {
        const moduleFile = path.join(currentPath, "go.mod");
        if (
            await fs
                .access(moduleFile)
                .then(() => true)
                .catch(() => false)
        )
            return currentPath;
        const parentPath = path.dirname(currentPath);
        if (parentPath === currentPath) return startPath;
        currentPath = parentPath;
    }
}

async function createTcpSession(
    request: DapLaunchRequest,
    publish: (event: DapClientEvent) => void,
    environment: NodeJS.ProcessEnv,
    command: string,
) {
    const adapterProcess = spawn(command, ["--port", "0"], {
        cwd: request.cwd,
        env: environment,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
    });
    const port = await new Promise<number>((resolve, reject) => {
        let output = "";
        const timeout = setTimeout(
            () =>
                reject(
                    new Error("CodeLLDB did not publish a TCP port in time."),
                ),
            10_000,
        );
        adapterProcess.stdout.on("data", (chunk: Buffer) => {
            output += chunk.toString("utf8");
            const match = output.match(/(?:port|listening on)\D+(\d+)/iu);
            if (match) {
                clearTimeout(timeout);
                resolve(Number(match[1]));
            }
        });
        adapterProcess.once("error", reject);
        adapterProcess.once("exit", (code) =>
            reject(
                new Error(
                    `CodeLLDB exited before opening a TCP port (${code ?? "unknown"}).`,
                ),
            ),
        );
    });
    const tcpTransport = await connectTcpTransport(port);
    const transport: DapTransport = {
        write: tcpTransport.write,
        close: () => {
            tcpTransport.close();
            adapterProcess.kill();
        },
        onData: tcpTransport.onData,
        onError: tcpTransport.onError,
        onClose: tcpTransport.onClose,
    };
    return new DapSession(
        request,
        publish,
        environment,
        undefined,
        undefined,
        command,
        "tcp",
        transport,
        adapterProcess,
    );
}
