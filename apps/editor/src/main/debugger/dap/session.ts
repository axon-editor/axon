/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from "electron";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import { randomUUID } from "crypto";
import path from "path";
import type { DebuggerAdapterId } from "../../../shared/editor/debugging/debugger";
import type {
  DapClientEvent,
  DapLaunchRequest,
  DapSessionSnapshot,
  DapStackFrame,
  DapThread,
  DapVariable,
} from "../../../shared/editor/debugging/dap";
import { getDeveloperToolSpawnEnvironment } from "../../process/environment";
import { resolveRuntimeCommand } from "../../languageTools/install/ecosystemInstaller";
import { NodeRuntimeManager } from "../setup/runtime/nodeRuntime";

const MAX_CONSOLE_ENTRIES = 100;
const MAX_PACKET_BYTES = 16 * 1024 * 1024;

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
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

// Adapter commands stay here so language contributions describe capabilities while
// the session owns the security-sensitive decision about which executable may run.
function adapterCommand(adapterId: DebuggerAdapterId, nodeCommand?: string) {
  const root = path.join(app.getPath("userData"), "debugger-adapters");
  if (adapterId === "node") {
    if (!nodeCommand) throw new Error("Node.js is required before starting the managed js-debug adapter.");
    return { command: nodeCommand, args: [path.join(root, "node", "js-debug", "src", "dapDebugServer.js")] };
  }
  if (adapterId === "go") return { command: path.join(root, "go", "bin", process.platform === "win32" ? "dlv.exe" : "dlv"), args: ["dap"] };
  if (adapterId === "python") {
    const python = process.platform === "win32"
      ? path.join(root, "python", "Scripts", "python.exe")
      : path.join(root, "python", "bin", "python");
    return { command: python, args: ["-m", "debugpy.adapter"] };
  }
  throw new Error("Managed Node.js debugging is not available yet.");
}

export class DapSession {
  readonly snapshot: DapSessionSnapshot;
  private readonly process: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<number, (response: DapResponse) => void>();
  private sequence = 0;
  private input = Buffer.alloc(0);

  private constructor(
    request: DapLaunchRequest,
    private readonly publish: (event: DapClientEvent) => void,
    environment: NodeJS.ProcessEnv,
    nodeCommand?: string,
  ) {
    const adapter = adapterCommand(request.adapterId, nodeCommand);
    this.snapshot = {
      sessionId: randomUUID(),
      adapterId: request.adapterId,
      state: "starting",
      threads: [],
      stackFrames: [],
      variables: [],
      console: [],
      error: null,
    };
    this.process = spawn(adapter.command, adapter.args, {
      cwd: request.cwd,
      env: environment,
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.process.stdout.on("data", (chunk: Buffer) => this.consume(chunk));
    this.process.stderr.on("data", (chunk: Buffer) => this.addConsole("stderr", chunk.toString("utf8")));
    this.process.once("error", (error) => this.fail(error.message));
    this.process.once("exit", () => {
      if (this.snapshot.state !== "error") this.snapshot.state = "terminated";
      this.emit();
      this.publish({ type: "closed", sessionId: this.snapshot.sessionId });
    });
    void this.initialize(request);
  }

  static async create(
    request: DapLaunchRequest,
    publish: (event: DapClientEvent) => void,
  ) {
    // Resolve the login-shell environment before spawning. GUI launches do not
    // inherit the same PATH as the developer's terminal, especially on macOS.
    const environment = await getDeveloperToolSpawnEnvironment();
    const nodeRuntime = request.adapterId === "node"
      ? await resolveRuntimeCommand(["node"]) ?? { command: await new NodeRuntimeManager().resolve() }
      : null;
    return new DapSession(request, publish, environment, nodeRuntime?.command ?? undefined);
  }

  request(command: string, argumentsValue?: Record<string, unknown>) {
    const requestSeq = ++this.sequence;
    // Register the resolver before writing because a fast adapter can answer
    // immediately, and the response must never arrive before it is tracked.
    const response = new Promise<DapResponse>((resolve) => this.pending.set(requestSeq, resolve));
    const payload = JSON.stringify({ seq: requestSeq, type: "request", command, arguments: argumentsValue });
    const packet = Buffer.from(`Content-Length: ${Buffer.byteLength(payload, "utf8")}\r\n\r\n${payload}`, "utf8");
    this.process.stdin.write(packet);
    return response;
  }

  close() {
    this.process.kill();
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
    if (!initialized.success) return this.fail(initialized.message ?? "Debugger initialization failed.");
    const launched = await this.request("launch", { program: request.program, cwd: request.cwd, args: request.args, noDebug: false });
    if (!launched.success) return this.fail(launched.message ?? "Debugger launch failed.");
    await this.request("configurationDone");
    this.snapshot.state = "running";
    this.emit();
  }

  private consume(chunk: Buffer) {
    this.input = Buffer.concat([this.input, chunk]);
    if (this.input.length > MAX_PACKET_BYTES) return this.fail("Debugger adapter sent an oversized protocol message.");
    while (true) {
      // stdout is a byte stream, not a message stream. The buffer handles both
      // split packets and multiple DAP packets delivered in one OS read.
      const headerEnd = this.input.indexOf("\r\n\r\n");
      if (headerEnd < 0) return;
      const header = this.input.subarray(0, headerEnd).toString("utf8");
      const length = Number(header.match(/Content-Length:\s*(\d+)/iu)?.[1]);
      if (!Number.isFinite(length)) return this.fail("Debugger adapter sent an invalid protocol header.");
      const packetEnd = headerEnd + 4 + length;
      if (this.input.length < packetEnd) return;
      const packet = this.input.subarray(headerEnd + 4, packetEnd).toString("utf8");
      this.input = this.input.subarray(packetEnd);
      try {
        this.handleMessage(JSON.parse(packet) as DapResponse | DapEvent);
      } catch (error) {
        this.fail(error instanceof Error ? error.message : "Debugger adapter sent invalid JSON.");
      }
    }
  }

  private handleMessage(message: DapResponse | DapEvent) {
    if (message.type === "response") {
      // Responses are matched by sequence rather than command because several
      // requests can be in flight while a stopped event is being inspected.
      this.pending.get(message.request_seq)?.(message);
      this.pending.delete(message.request_seq);
      return;
    }
    if (message.event === "stopped") {
      this.snapshot.state = "stopped";
      // Stack and variable data is only valid after the adapter reports a stop.
      void this.refreshStoppedState(asRecord(message.body).threadId as number | undefined);
    }
    if (message.event === "continued") this.snapshot.state = "running";
    if (message.event === "output") {
      const body = asRecord(message.body);
      this.addConsole(String(body.category ?? "console"), String(body.output ?? ""));
    }
    if (message.event === "terminated" || message.event === "exited") this.snapshot.state = "terminated";
    this.emit();
  }

  private async refreshStoppedState(threadId?: number) {
    const threads = await this.request("threads");
    this.snapshot.threads = (asRecord(threads.body).threads as DapThread[] | undefined) ?? [];
    const selectedThread = threadId ?? this.snapshot.threads[0]?.id;
    if (!selectedThread) return this.emit();
    const stack = await this.request("stackTrace", { threadId: selectedThread });
    const frames = (asRecord(stack.body).stackFrames as Array<Record<string, unknown>> | undefined) ?? [];
    this.snapshot.stackFrames = frames.map((frame): DapStackFrame => ({
      id: Number(frame.id),
      name: String(frame.name ?? "anonymous"),
      filePath: typeof asRecord(frame.source).path === "string" ? asRecord(frame.source).path as string : null,
      lineNumber: typeof frame.line === "number" ? frame.line : null,
    }));
    // DAP exposes locals through scopes and variable references, so each stop
    // refreshes the chain instead of retaining stale values from the prior frame.
    const scopes = await this.request("scopes", { frameId: this.snapshot.stackFrames[0]?.id });
    const scope = (asRecord(scopes.body).scopes as Array<Record<string, unknown>> | undefined)?.[0];
    if (typeof scope?.variablesReference === "number") {
      const variables = await this.request("variables", { variablesReference: scope.variablesReference });
      this.snapshot.variables = ((asRecord(variables.body).variables as Array<Record<string, unknown>> | undefined) ?? []).map((variable): DapVariable => ({
        name: String(variable.name ?? ""),
        value: String(variable.value ?? ""),
        variablesReference: Number(variable.variablesReference ?? 0),
      }));
    }
    this.emit();
  }

  private addConsole(category: string, output: string) {
    this.snapshot.console = [...this.snapshot.console, { category, output }].slice(-MAX_CONSOLE_ENTRIES);
    this.emit();
  }

  private fail(message: string) {
    this.snapshot.state = "error";
    this.snapshot.error = message;
    this.emit();
  }

  private emit() {
    // Clone collections at the IPC boundary so a later adapter event cannot
    // mutate a snapshot that the renderer is already rendering.
    this.publish({ type: "snapshot", snapshot: { ...this.snapshot, threads: [...this.snapshot.threads], stackFrames: [...this.snapshot.stackFrames], variables: [...this.snapshot.variables], console: [...this.snapshot.console] } });
  }
}
