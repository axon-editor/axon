/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { app } from "electron";
import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";
import type {
  DebuggerAdapterId,
  DebuggerAdapterInstallResult,
  DebuggerAdapterStatus,
} from "../../../shared/editor/debugging/debugger";
import { getDeveloperToolSpawnEnvironment } from "../../process/environment";
import { resolveRuntimeCommand, runManagedToolCommand } from "../../languageTools/install/ecosystemInstaller";

const execFileAsync = promisify(execFile);
const DEBUGGER_ROOT = "debugger-adapters";
const DELVE_VERSION = "v1.27.2";
const DEBUGPY_VERSION = "1.8.22";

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

  async listStatuses(): Promise<DebuggerAdapterStatus[]> {
    return Promise.all([
      this.getNodeStatus(),
      this.getGoStatus(),
      this.getPythonStatus(),
    ]);
  }

  async install(id: DebuggerAdapterId): Promise<DebuggerAdapterInstallResult> {
    if (id === "node") {
      return {
        ok: false,
        message: "Node.js managed adapter downloads are not wired yet.",
        status: adapterStatus("node", "unsupported", "Managed js-debug download is coming next."),
      };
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
    const runtime = await resolveRuntimeCommand(["node"]);
    return runtime
      ? adapterStatus("node", "available", "Node.js is available; managed js-debug is not installed.", await commandVersion(runtime.command, ["--version"]))
      : adapterStatus("node", "missing", "Install Node.js to debug JavaScript and TypeScript.");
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
}
