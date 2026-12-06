/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from "electron";
import { execFile } from "child_process";
import { createHash } from "crypto";
import fs from "fs/promises";
import https from "https";
import path from "path";
import { promisify } from "util";
import type {
  DebuggerAdapterId,
  DebuggerAdapterInstallResult,
  DebuggerAdapterStatus,
} from "../../../shared/editor/debugging/debugger";
import { getDeveloperToolSpawnEnvironment } from "../../process/environment";
import { resolveRuntimeCommand, runManagedToolCommand } from "../../languageTools/install/ecosystemInstaller";
import { NodeRuntimeManager } from "./runtime/nodeRuntime";

const execFileAsync = promisify(execFile);
const DEBUGGER_ROOT = "debugger-adapters";
const DELVE_VERSION = "v1.27.2";
const DEBUGPY_VERSION = "1.8.22";
const JS_DEBUG_VERSION = "v1.140.1";
const JS_DEBUG_SHA256 = "c72fab31bcbfdce6ad1f42adfd28eff8d4681dd3b03b5e2e6f9e72e6f9927faf";
const JS_DEBUG_URL = `https://github.com/microsoft/vscode-js-debug/releases/download/${JS_DEBUG_VERSION}/js-debug-dap-${JS_DEBUG_VERSION}.tar.gz`;
const MAX_DOWNLOAD_BYTES = 32 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const adapterLabels: Record<DebuggerAdapterId, string> = {
  node: "Node.js",
  go: "Go",
  python: "Python",
};

function adapterStatus(
  id: DebuggerAdapterId,
  state: DebuggerAdapterStatus["state"],
  detail: string,
  version: string | null = null,
): DebuggerAdapterStatus {
  return { id, label: adapterLabels[id], state, version, detail };
}

async function commandVersion(command: string, args: string[]) {
  try {
    const result = await execFileAsync(command, args, { timeout: 5_000 });
    return `${result.stdout}${result.stderr}`.trim().split(/\r?\n/u)[0] ?? null;
  } catch {
    return null;
  }
}

export class DebuggerAdapterManager {
  private readonly root = path.join(app.getPath("userData"), DEBUGGER_ROOT);
  private readonly nodeRuntime = new NodeRuntimeManager();

  async listStatuses(): Promise<DebuggerAdapterStatus[]> {
    return Promise.all([
      this.getNodeStatus(),
      this.getGoStatus(),
      this.getPythonStatus(),
    ]);
  }

  async install(id: DebuggerAdapterId): Promise<DebuggerAdapterInstallResult> {
    if (id === "node") {
      return this.installNodeAdapter();
    }

    const environment = await getDeveloperToolSpawnEnvironment();
    if (id === "go") {
      const runtime = await resolveRuntimeCommand(["go"]);
      if (!runtime) return this.failed(id, "Go is required before Axon can install Delve.");
      const binRoot = path.join(this.root, "go", "bin");
      await fs.mkdir(binRoot, { recursive: true });
      await runManagedToolCommand({
        command: runtime.command,
        args: ["install", `github.com/go-delve/delve/cmd/dlv@${DELVE_VERSION}`],
        cwd: binRoot,
        env: { ...environment, ...runtime.env, GOBIN: binRoot },
        signal: new AbortController().signal,
      });
      return this.success(id, `Delve ${DELVE_VERSION} installed in Axon’s managed tools directory.`);
    }

    const runtime = await resolveRuntimeCommand(["python3", "python"]);
    if (!runtime) return this.failed(id, "Python is required before Axon can install debugpy.");
    const environmentRoot = path.join(this.root, "python");
    const pythonPath = process.platform === "win32"
      ? path.join(environmentRoot, "Scripts", "python.exe")
      : path.join(environmentRoot, "bin", "python");
    await fs.mkdir(this.root, { recursive: true });
    const pythonExists = await fs.access(pythonPath).then(() => true).catch(() => false);
    if (!pythonExists) {
      await runManagedToolCommand({
        command: runtime.command,
        args: ["-m", "venv", environmentRoot],
        cwd: this.root,
        env: { ...environment, ...runtime.env },
        signal: new AbortController().signal,
      });
    }
    await runManagedToolCommand({
      command: pythonPath,
      args: ["-m", "pip", "install", "--disable-pip-version-check", "--no-input", `debugpy==${DEBUGPY_VERSION}`],
      cwd: environmentRoot,
      env: { ...environment, ...runtime.env },
      signal: new AbortController().signal,
    });
    return this.success(id, `debugpy ${DEBUGPY_VERSION} installed in Axon’s managed tools directory.`);
  }

  private async getNodeStatus() {
    const runtime = await this.nodeRuntime.resolve();
    const serverPath = path.join(this.root, "node", "js-debug", "src", "dapDebugServer.js");
    const installed = await fs.access(serverPath).then(() => true).catch(() => false);
    if (installed && runtime) return adapterStatus("node", "installed", `js-debug ${JS_DEBUG_VERSION} is installed in Axon’s managed tools directory.`, JS_DEBUG_VERSION);
    if (!runtime) return adapterStatus("node", "missing", "Axon will install a private Node.js runtime before js-debug.");
    return adapterStatus("node", "available", "Node.js is available; install the managed js-debug adapter.", await commandVersion(runtime, ["--version"]));
  }

  private async getGoStatus() {
    const binary = path.join(this.root, "go", "bin", process.platform === "win32" ? "dlv.exe" : "dlv");
    const installed = await fs.access(binary).then(() => true).catch(() => false);
    return installed
      ? adapterStatus("go", "installed", "Delve is installed in Axon’s managed tools directory.", await commandVersion(binary, ["version"]))
      : adapterStatus("go", "missing", "Install Delve into Axon’s managed tools directory.");
  }

  private async getPythonStatus() {
    const pythonPath = process.platform === "win32"
      ? path.join(this.root, "python", "Scripts", "python.exe")
      : path.join(this.root, "python", "bin", "python");
    const installed = await fs.access(pythonPath).then(() => true).catch(() => false);
    return installed
      ? adapterStatus("python", "installed", "debugpy is installed in Axon’s managed Python environment.", await commandVersion(pythonPath, ["-m", "debugpy", "--version"]))
      : adapterStatus("python", "missing", "Install debugpy into Axon’s managed Python environment.");
  }

  private async failed(id: DebuggerAdapterId, message: string): Promise<DebuggerAdapterInstallResult> {
    return { ok: false, message, status: adapterStatus(id, "missing", message) };
  }

  private async success(id: DebuggerAdapterId, message: string): Promise<DebuggerAdapterInstallResult> {
    const statuses = await this.listStatuses();
    return { ok: true, message, status: statuses.find((status) => status.id === id) ?? adapterStatus(id, "installed", message) };
  }

  private async installNodeAdapter(): Promise<DebuggerAdapterInstallResult> {
    const runtime = await this.nodeRuntime.resolve();
    if (!runtime) await this.nodeRuntime.install();
    const archivePath = path.join(this.root, "downloads", `js-debug-dap-${JS_DEBUG_VERSION}.tar.gz`);
    const stagingRoot = path.join(this.root, "staging", `node-${JS_DEBUG_VERSION}`);
    const finalRoot = path.join(this.root, "node");
    await fs.mkdir(path.dirname(archivePath), { recursive: true });
    await fs.mkdir(stagingRoot, { recursive: true });
    // The archive is downloaded into Axon's private root, verified, and only
    // then extracted so a failed or tampered release cannot replace the adapter.
    const archive = await downloadArchive(JS_DEBUG_URL);
    const digest = createHash("sha256").update(archive).digest("hex");
    if (digest !== JS_DEBUG_SHA256) throw new Error("The downloaded js-debug archive failed SHA-256 verification.");
    await fs.writeFile(archivePath, archive);
    await execFileAsync("tar", ["-xzf", archivePath, "-C", stagingRoot]);
    await fs.rm(finalRoot, { recursive: true, force: true });
    await fs.rename(path.join(stagingRoot, "js-debug"), finalRoot);
    return this.success("node", `js-debug ${JS_DEBUG_VERSION} installed in Axon’s managed tools directory.`);
  }
}

function downloadArchive(url: string, redirectCount = 0): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    https.get(url, (response) => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        if (redirectCount >= MAX_REDIRECTS) {
          reject(new Error("js-debug download exceeded the redirect limit."));
          return;
        }
        void downloadArchive(response.headers.location, redirectCount + 1).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`js-debug download failed with HTTP ${response.statusCode ?? "unknown"}.`));
        return;
      }
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      response.on("data", (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_DOWNLOAD_BYTES) {
          response.destroy(new Error("js-debug download exceeded the size limit."));
          return;
        }
        chunks.push(chunk);
      });
      response.once("end", () => resolve(Buffer.concat(chunks)));
      response.once("error", reject);
    }).once("error", reject);
  });
}
