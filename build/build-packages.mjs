/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { spawnSync } from "node:child_process";
import { summarizeSpawnFailure } from "./build-diagnostics.mjs";

const npmExecPath = process.env.npm_execpath;

const packageBuilds = [
  ["@axon/previews-api", "previews API"],
  ["@axon/tabs-api", "tabs API"],
  ["@axon/terminal-api", "terminal API"],
  ["@axon/agent-api", "agent API"],
  ["@axon/workspace-api", "workspace API"],
  ["@axon/git-api", "git API"],
  ["@axon/settings-api", "settings API"],
  ["@axon/tasks-api", "tasks API"],
  ["@axon/testing-api", "testing API"],
  ["@axon/debug-api", "debug API"],
  ["@axon/languages-api", "languages API"],
  ["@axon/webview-api", "webview API"],
  ["@axon/storage-api", "storage API"],
  ["@axon/output-api", "output API"],
  ["@axon/toast-api", "toast API"],
  ["@axon/extension-api", "extension API"],
  ["@axon/protocol", "shared protocol"],
  ["@axon/ipc", "shared IPC channels"],
  ["@axon/config", "shared config"],
];

for (const [workspace, label] of packageBuilds) {
  // The root build step owns package orchestration because these packages are
  // consumed by both Electron and future extension tooling. Keeping the order
  // here avoids hiding cross-package dependencies inside the editor app, which
  // is exactly what the repository split is meant to prevent.
  //
  // I run npm through Node's current executable instead of spawning `npm` or
  // `npm.cmd` directly. Windows CI can reject command-shim spawning with EINVAL,
  // while npm exposes its real JS entrypoint through npm_execpath whenever this
  // script is launched from an npm lifecycle. Falling back to `npm` keeps direct
  // local execution useful, but release builds take the shim-free path.
  const command = npmExecPath ? process.execPath : "npm";
  const args = npmExecPath
    ? [npmExecPath, "--workspace", workspace, "run", "build"]
    : ["--workspace", workspace, "run", "build"];
  const result = spawnSync(
    command,
    args,
    { stdio: "inherit" },
  );

  if (result.error) {
    summarizeSpawnFailure({ label, result });
    throw result.error;
  }

  if (result.status !== 0) {
    summarizeSpawnFailure({ label, result });
    throw new Error(`Failed to build ${label}.`);
  }
}
